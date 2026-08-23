<?php

namespace App\Console\Commands;

use App\Models\Poll;
use App\Services\PollPayload;
use App\Services\PollUpdatedNotifier;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CloseExpiredPolls extends Command
{
    protected $signature = 'polls:close-expired';

    protected $description = 'Close polls whose configured deadline has passed.';

    public function handle(PollPayload $pollPayload, PollUpdatedNotifier $pollUpdatedNotifier): int
    {
        $pollIds = Poll::query()
            ->whereNull('closed_at')
            ->whereNotNull('closes_at')
            ->where('closes_at', '<=', now())
            ->pluck('id');

        $closedCount = 0;

        foreach ($pollIds as $pollId) {
            $closedPoll = DB::transaction(function () use ($pollId): ?Poll {
                $poll = Poll::query()->lockForUpdate()->find($pollId);

                if ($poll === null || $poll->closed_at !== null || $poll->closes_at === null || $poll->closes_at->isFuture()) {
                    return null;
                }

                $poll->increment('results_version', 1, ['closed_at' => now()]);

                return $poll;
            });

            if ($closedPoll === null) {
                continue;
            }

            $pollUpdatedNotifier->notify($pollPayload->toArray($closedPoll), 'closed');
            $closedCount++;
        }

        $this->components->info("{$closedCount} enquete(s) encerrada(s).");

        return self::SUCCESS;
    }
}
