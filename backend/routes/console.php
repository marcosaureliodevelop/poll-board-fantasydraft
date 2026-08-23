<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// The command locks each poll row, so a scheduler-level overlap mutex is not
// needed and cannot leave future one-second runs blocked after a restart.
Schedule::command('polls:close-expired')->everySecond();
