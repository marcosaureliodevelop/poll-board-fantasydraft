<?php

namespace App\Http\Resources;

use App\Models\PollOption;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Poll */
class PollResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'results_version' => $this->results_version,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'closes_at' => $this->closes_at?->toISOString(),
            'closed_at' => $this->closed_at?->toISOString(),
            'is_closed' => $this->isClosed(),
            'options' => $this->options
                ->sortBy('position')
                ->values()
                ->map(static fn (PollOption $option): array => [
                    'id' => $option->id,
                    'label' => $option->label,
                    'votes_count' => (int) ($option->votes_count ?? 0),
                ])
                ->all(),
        ];
    }
}
