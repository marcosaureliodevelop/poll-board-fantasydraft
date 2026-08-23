<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class PollUpdatedNotifier
{
    /**
     * Sends a completed poll snapshot to the Node/ws relay.
     *
     * The relay contract is POST /events/poll-updated with
     * {"poll_id": number, "poll": object, "change_type": string}. Failures are intentionally non-fatal:
     * a successful database mutation must remain successful even if the relay is offline.
     *
     * @param array<string, mixed> $poll
     */
    public function notify(array $poll, string $changeType = 'updated'): void
    {
        $url = config('services.realtime.webhook_url');

        if (! is_string($url) || trim($url) === '') {
            return;
        }

        try {
            $request = Http::acceptJson()
                ->timeout(max(1, (int) config('services.realtime.timeout', 2)));

            $token = config('services.realtime.token');

            if (is_string($token) && trim($token) !== '') {
                $request = $request->withToken($token);
            }

            $response = $request->post($url, [
                    'poll_id' => $poll['id'],
                    'poll' => $poll,
                    'change_type' => $changeType,
            ]);

            if (! $response->successful()) {
                Log::warning('Unable to publish poll update to realtime relay.', [
                    'poll_id' => $poll['id'],
                    'status' => $response->status(),
                ]);
            }
        } catch (ConnectionException $exception) {
            Log::warning('Realtime relay is unavailable.', [
                'poll_id' => $poll['id'],
                'exception' => $exception->getMessage(),
            ]);
        } catch (Throwable $exception) {
            Log::error('Unexpected error while publishing a poll update.', [
                'poll_id' => $poll['id'],
                'exception' => $exception,
            ]);
        }
    }
}
