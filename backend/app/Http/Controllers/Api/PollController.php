<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePollRequest;
use App\Http\Requests\VoteRequest;
use App\Models\Poll;
use App\Models\Vote;
use App\Services\PollPayload;
use App\Services\PollUpdatedNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PollController extends Controller
{
    public function __construct(
        private readonly PollPayload $pollPayload,
        private readonly PollUpdatedNotifier $pollUpdatedNotifier,
    ) {
    }

    public function index(): JsonResponse
    {
        $polls = Poll::query()
            ->withCount('votes')
            ->orderByDesc('id')
            ->get()
            ->map(static fn (Poll $poll): array => [
                'id' => $poll->id,
                'title' => $poll->title,
                'votes_count' => (int) $poll->votes_count,
                'closes_at' => $poll->closes_at?->toISOString(),
                'closed_at' => $poll->closed_at?->toISOString(),
                'is_closed' => $poll->isClosed(),
            ])
            ->values()
            ->all();

        return response()->json($polls);
    }

    public function store(StorePollRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $poll = DB::transaction(function () use ($validated): Poll {
            $poll = Poll::query()->create([
                'title' => $validated['title'],
                'closes_at' => now()->addMinutes($validated['duration_minutes']),
            ]);

            $options = array_values($validated['options']);

            $poll->options()->createMany(array_map(
                static fn (array $option, int $index): array => [
                    'label' => $option['label'],
                    'position' => $index + 1,
                ],
                $options,
                array_keys($options),
            ));

            return $poll;
        });

        $payload = $this->pollPayload->toArray($poll);
        $this->pollUpdatedNotifier->notify($payload, 'created');

        return response()->json($payload, 201);
    }

    public function show(Poll $poll, Request $request): JsonResponse
    {
        return response()->json($this->pollPayload->toArray(
            $poll,
            $this->optionalVoterKey($request),
        ));
    }

    public function vote(VoteRequest $request, Poll $poll): JsonResponse
    {
        $validated = $request->validated();
        $voterKey = $request->voterKey();

        $voteOutcome = DB::transaction(function () use ($poll, $validated, $request, $voterKey): array {
            // The row lock protects vote totals, duplicate checks and the monotonic version.
            $lockedPoll = Poll::query()->lockForUpdate()->findOrFail($poll->getKey());

            if ($lockedPoll->isClosed()) {
                $wasClosedNow = false;

                if ($lockedPoll->closed_at === null) {
                    $lockedPoll->increment('results_version', 1, ['closed_at' => now()]);
                    $wasClosedNow = true;
                }

                return [
                    'poll' => $lockedPoll,
                    'is_closed' => true,
                    'was_closed_now' => $wasClosedNow,
                ];
            }

            $option = $lockedPoll->options()
                ->whereKey($validated['option_id'])
                ->first();

            if ($option === null) {
                throw ValidationException::withMessages([
                    'option_id' => ['A opção informada não pertence a esta enquete.'],
                ]);
            }

            $alreadyVoted = Vote::query()
                ->where('poll_id', $lockedPoll->getKey())
                ->where('voter_key', $voterKey)
                ->exists();

            if ($alreadyVoted) {
                throw ValidationException::withMessages([
                    'poll' => ['Você já votou nesta enquete.'],
                ]);
            }

            Vote::query()->create([
                'poll_id' => $lockedPoll->getKey(),
                'poll_option_id' => $option->getKey(),
                'user_id' => $request->user()->getAuthIdentifier(),
                'voter_key' => $voterKey,
            ]);

            $lockedPoll->increment('results_version');

            return [
                'poll' => $lockedPoll,
                'is_closed' => false,
                'was_closed_now' => false,
            ];
        });

        /** @var Poll $updatedPoll */
        $updatedPoll = $voteOutcome['poll'];
        $broadcastPayload = $this->pollPayload->toArray($updatedPoll);

        if ($voteOutcome['was_closed_now']) {
            $this->pollUpdatedNotifier->notify($broadcastPayload, 'closed');
        }

        if ($voteOutcome['is_closed']) {
            throw ValidationException::withMessages([
                'poll' => ['Esta enquete foi encerrada e não aceita novos votos.'],
            ]);
        }

        // The WebSocket snapshot never contains a browser-specific voter key.
        $this->pollUpdatedNotifier->notify($broadcastPayload);

        return response()->json($this->pollPayload->toArray($updatedPoll, $voterKey));
    }

    private function optionalVoterKey(Request $request): ?string
    {
        $voterKey = $request->header('X-Voter-Id');

        return is_string($voterKey) && Str::isUuid($voterKey) ? $voterKey : null;
    }
}
