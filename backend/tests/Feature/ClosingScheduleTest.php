<?php

namespace Tests\Feature;

use Illuminate\Console\Scheduling\Schedule;
use Tests\TestCase;

class ClosingScheduleTest extends TestCase
{
    public function test_expired_polls_are_checked_every_second(): void
    {
        $event = collect(app(Schedule::class)->events())->first(
            static fn ($event): bool => str_contains($event->command, 'polls:close-expired'),
        );

        $this->assertNotNull($event);
        $this->assertSame(1, $event->repeatSeconds);
    }
}