<?php

return [
    'realtime' => [
        'webhook_url' => env('REALTIME_WEBHOOK_URL'),
        'timeout' => (int) env('REALTIME_WEBHOOK_TIMEOUT', 2),
        'token' => env('REALTIME_WEBHOOK_TOKEN'),
    ],
];
