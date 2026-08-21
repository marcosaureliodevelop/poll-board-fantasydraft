<?php

namespace Database\Factories;

use App\Models\Poll;
use App\Models\PollOption;
use App\Models\User;
use App\Models\Vote;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Vote> */
class VoteFactory extends Factory
{
    protected $model = Vote::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'poll_id' => Poll::factory(),
            'poll_option_id' => PollOption::factory(),
            'user_id' => User::factory(),
            'voter_key' => fake()->uuid(),
        ];
    }

    public function forPollOption(PollOption $option): static
    {
        return $this->state(fn (array $attributes): array => [
            'poll_id' => $option->poll_id,
            'poll_option_id' => $option->id,
        ]);
    }
}
