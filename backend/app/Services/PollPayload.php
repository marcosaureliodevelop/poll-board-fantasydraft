<?php

namespace App\Services;

use App\Http\Resources\PollResource;
use App\Models\Poll;
use App\Models\Vote;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PollPayload
{
    /**
     * Reloads a poll in the exact shape emitted by both REST and WebSocket channels.
     * Viewer-specific vote information is intentionally omitted from WebSocket payloads.
     *
     * @return array<string, mixed>
     */
    public function toArray(Poll $poll, ?string $voterKey = null): array
    {
        $poll = Poll::query()
            ->with([
                'options' => static function (HasMany $query): void {
                    $query->orderBy('position')->orderBy('id')->withCount('votes');
                },
            ])
            ->findOrFail($poll->getKey());

        $payload = PollResource::make($poll)->resolve();

        if ($voterKey !== null) {
            $payload['voted_option_ids'] = Vote::query()
                ->where('poll_id', $poll->getKey())
                ->where('voter_key', $voterKey)
                ->pluck('poll_option_id')
                ->map(static fn (mixed $optionId): int => (int) $optionId)
                ->all();
        }

        return $payload;
    }
}
