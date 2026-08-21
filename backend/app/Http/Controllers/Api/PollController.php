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
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PollController extends Controller
{
    public function __construct(
        private readonly PollPayload $pollPayload,
        private readonly PollUpdatedNotifier $pollUpdatedNotifier,
    ) {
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

        return response()->json($this->pollPayload->toArray($poll), 201);
    }

    public function show(Poll $poll): JsonResponse
    {
        return response()->json($this->pollPayload->toArray($poll));
    }

    public function vote(VoteRequest $request, Poll $poll): JsonResponse
    {
        $validated = $request->validated();

        $voteOutcome = DB::transaction(function () use ($poll, $validated, $request): array {
            // The row lock protects vote totals and the monotonic results version.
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

            Vote::query()->create([
                'poll_id' => $lockedPoll->getKey(),
                'poll_option_id' => $option->getKey(),
                'user_id' => $request->user()->getAuthIdentifier(),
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
        $payload = $this->pollPayload->toArray($updatedPoll);

        if ($voteOutcome['was_closed_now']) {
            $this->pollUpdatedNotifier->notify($payload);
        }

        if ($voteOutcome['is_closed']) {
            throw ValidationException::withMessages([
                'poll' => ['Esta enquete foi encerrada e não aceita novos votos.'],
            ]);
        }

        // A relay failure must not roll back a valid vote; it is logged by the notifier instead.
        $this->pollUpdatedNotifier->notify($payload);

        return response()->json($payload);
    }
}
