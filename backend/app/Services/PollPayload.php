<?php

namespace App\Services;

use App\Http\Resources\PollResource;
use App\Models\Poll;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PollPayload
{
    /**
     * Reloads a poll in the exact shape emitted by both REST and WebSocket channels.
     */
    public function toArray(Poll $poll): array
    {
        $poll = Poll::query()
            ->with([
                'options' => static function (HasMany $query): void {
                    $query->orderBy('position')->orderBy('id')->withCount('votes');
                },
            ])
            ->findOrFail($poll->getKey());

        return PollResource::make($poll)->resolve();
    }
}
