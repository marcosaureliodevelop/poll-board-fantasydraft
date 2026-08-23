<?php

namespace Tests\Feature;

use App\Models\Poll;
use App\Models\PollOption;
use App\Models\User;
use App\Models\Vote;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PollApiTest extends TestCase
{
    use RefreshDatabase;

    private const VOTER_KEY = 'd6f3ffbf-7c0a-4dea-b3da-3d7b1a9e844a';

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('services.realtime.webhook_url', null);
        $this->withHeader('X-Voter-Id', self::VOTER_KEY);
    }

    public function test_all_poll_api_routes_require_sanctum_authentication(): void
    {
        $poll = Poll::factory()->create();

        $this->getJson('/api/polls')->assertUnauthorized();
        $this->getJson("/api/polls/{$poll->id}")->assertUnauthorized();
        $this->postJson('/api/polls', [])->assertUnauthorized();
        $this->postJson("/api/polls/{$poll->id}/vote", [])->assertUnauthorized();
    }

    public function test_an_authenticated_user_can_create_a_poll_with_a_direct_json_response(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('feature-test')->plainTextToken;

        $response = $this->withToken($token)->postJson('/api/polls', [
            'title' => 'Qual linguagem você prefere?',
            'duration_minutes' => 30,
            'options' => [
                ['label' => 'PHP'],
                ['label' => 'JavaScript'],
            ],
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('title', 'Qual linguagem você prefere?')
            ->assertJsonPath('results_version', 0)
            ->assertJsonPath('options.0.label', 'PHP')
            ->assertJsonPath('options.0.votes_count', 0)
            ->assertJsonMissingPath('data');

        $this->assertDatabaseHas('polls', ['title' => 'Qual linguagem você prefere?']);
        $this->assertDatabaseCount('poll_options', 2);
    }

    public function test_an_authenticated_user_can_fetch_a_poll_with_its_current_totals(): void
    {
        $poll = Poll::factory()->create(['title' => 'Enquete carregada']);
        $option = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'label' => 'Opção A',
            'position' => 1,
        ]);
        $voter = User::factory()->create();
        Vote::query()->create([
            'poll_id' => $poll->id,
            'poll_option_id' => $option->id,
            'user_id' => $voter->id,
            'voter_key' => self::VOTER_KEY,
        ]);

        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->getJson("/api/polls/{$poll->id}")
            ->assertOk()
            ->assertJsonPath('id', $poll->id)
            ->assertJsonPath('title', 'Enquete carregada')
            ->assertJsonPath('results_version', 0)
            ->assertJsonPath('options.0.id', $option->id)
            ->assertJsonPath('options.0.votes_count', 1)
            ->assertJsonPath('voted_option_ids.0', $option->id)
            ->assertJsonMissingPath('data');
    }

    public function test_each_vote_updates_the_snapshot_and_is_counted_independently(): void
    {
        $poll = Poll::factory()->create();
        $php = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'label' => 'PHP',
            'position' => 1,
        ]);
        $javascript = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'label' => 'JavaScript',
            'position' => 2,
        ]);

        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $php->id])
            ->assertOk()
            ->assertJsonPath('id', $poll->id)
            ->assertJsonPath('results_version', 1)
            ->assertJsonPath('options.0.votes_count', 1)
            ->assertJsonPath('voted_option_ids.0', $php->id)
            ->assertJsonPath('options.1.votes_count', 0);

        $this->withHeader('X-Voter-Id', 'ee79e1f0-1f77-41de-9c77-e7544d351601')
            ->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $javascript->id])
            ->assertOk()
            ->assertJsonPath('results_version', 2)
            ->assertJsonPath('options.0.votes_count', 1)
            ->assertJsonPath('voted_option_ids.0', $javascript->id)
            ->assertJsonPath('options.1.votes_count', 1);

        $this->assertDatabaseCount('votes', 2);
        $this->assertDatabaseHas('votes', [
            'poll_id' => $poll->id,
            'poll_option_id' => $php->id,
        ]);
        $this->assertDatabaseHas('votes', [
            'poll_id' => $poll->id,
            'poll_option_id' => $javascript->id,
        ]);
    }

    public function test_a_vote_forwards_the_complete_versioned_snapshot_to_the_websocket_relay(): void
    {
        $poll = Poll::factory()->create();
        $option = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'position' => 1,
        ]);

        config()->set('services.realtime.webhook_url', 'http://realtime.test/events/poll-updated');
        config()->set('services.realtime.token', 'relay-secret');
        Http::fake([
            'http://realtime.test/events/poll-updated' => Http::response(['delivered' => 1], 202),
        ]);
        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $option->id])
            ->assertOk()
            ->assertJsonPath('results_version', 1);

        Http::assertSent(function (ClientRequest $request) use ($poll, $option): bool {
            return $request->method() === 'POST'
                && $request->url() === 'http://realtime.test/events/poll-updated'
                && $request->hasHeader('Authorization', 'Bearer relay-secret')
                && $request['poll_id'] === $poll->id
                && $request['change_type'] === 'updated'
                && $request['poll']['id'] === $poll->id
                && $request['poll']['results_version'] === 1
                && $request['poll']['options'][0]['id'] === $option->id
                && $request['poll']['options'][0]['votes_count'] === 1;
        });
    }

    public function test_a_vote_cannot_target_an_option_from_a_different_poll(): void
    {
        $poll = Poll::factory()->create();
        $otherOption = PollOption::factory()->create();

        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $otherOption->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('option_id');
    }

    public function test_an_expired_poll_is_closed_and_rejects_votes(): void
    {
        $poll = Poll::factory()->create(['closes_at' => now()->subMinute()]);
        $option = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'position' => 1,
        ]);

        config()->set('services.realtime.webhook_url', 'http://realtime.test/events/poll-updated');
        Http::fake([
            'http://realtime.test/events/poll-updated' => Http::response(['delivered' => 1], 202),
        ]);
        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $option->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('poll');

        $poll->refresh();

        $this->assertNotNull($poll->closed_at);
        $this->assertSame(1, $poll->results_version);
        $this->assertDatabaseCount('votes', 0);
        Http::assertSent(function (ClientRequest $request) use ($poll): bool {
            return $request->method() === 'POST'
                && $request['poll_id'] === $poll->id
                && $request['change_type'] === 'closed'
                && $request['poll']['is_closed'] === true;
        });
    }

    public function test_the_scheduler_closes_expired_polls(): void
    {
        $poll = Poll::factory()->create(['closes_at' => now()->subMinute()]);

        $this->artisan('polls:close-expired')->assertSuccessful();

        $poll->refresh();

        $this->assertNotNull($poll->closed_at);
        $this->assertSame(1, $poll->results_version);
    }


    public function test_a_voter_cannot_vote_twice_in_the_same_poll(): void
    {
        $poll = Poll::factory()->create();
        $php = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'position' => 1,
        ]);
        $javascript = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'position' => 2,
        ]);

        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $php->id])
            ->assertOk()
            ->assertJsonPath('voted_option_ids.0', $php->id);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $javascript->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('poll');

        $this->assertDatabaseCount('votes', 1);
        $this->assertDatabaseHas('votes', [
            'poll_id' => $poll->id,
            'poll_option_id' => $php->id,
            'voter_key' => self::VOTER_KEY,
        ]);
    }


    public function test_a_different_browser_identity_can_vote_for_the_same_option(): void
    {
        $poll = Poll::factory()->create();
        $option = PollOption::factory()->create([
            'poll_id' => $poll->id,
            'position' => 1,
        ]);

        Sanctum::actingAs(User::factory()->create(), ['*']);

        $this->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $option->id])
            ->assertOk();

        $this->withHeader('X-Voter-Id', 'ee79e1f0-1f77-41de-9c77-e7544d351601')
            ->postJson("/api/polls/{$poll->id}/vote", ['option_id' => $option->id])
            ->assertOk()
            ->assertJsonPath('options.0.votes_count', 2);

        $this->assertDatabaseCount('votes', 2);
    }


    public function test_an_authenticated_user_can_list_static_poll_summaries(): void
    {
        $openPoll = Poll::factory()->create([
            'title' => 'Enquete aberta',
            'closes_at' => now()->addHour(),
        ]);
        $closedPoll = Poll::factory()->create([
            'title' => 'Enquete encerrada',
            'closes_at' => now()->subMinute(),
        ]);
        $option = PollOption::factory()->create([
            'poll_id' => $openPoll->id,
            'position' => 1,
        ]);
        $closedOption = PollOption::factory()->create([
            'poll_id' => $closedPoll->id,
            'position' => 1,
        ]);
        $user = User::factory()->create();

        Vote::query()->create([
            'poll_id' => $openPoll->id,
            'poll_option_id' => $option->id,
            'user_id' => $user->id,
            'voter_key' => 'aa93beca-0670-4b0d-aad9-6f10e67446b3',
        ]);
        Vote::query()->create([
            'poll_id' => $openPoll->id,
            'poll_option_id' => $option->id,
            'user_id' => $user->id,
            'voter_key' => '1be9d40d-0244-424c-b488-dfa570be2cf4',
        ]);
        Vote::query()->create([
            'poll_id' => $closedPoll->id,
            'poll_option_id' => $closedOption->id,
            'user_id' => $user->id,
            'voter_key' => 'bf6532a6-087f-4277-9c33-9eac911302f8',
        ]);

        Sanctum::actingAs($user, ['*']);

        $this->getJson('/api/polls')
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.id', $closedPoll->id)
            ->assertJsonPath('0.title', 'Enquete encerrada')
            ->assertJsonPath('0.is_closed', true)
            ->assertJsonPath('0.votes_count', 1)
            ->assertJsonPath('1.id', $openPoll->id)
            ->assertJsonPath('1.is_closed', false)
            ->assertJsonPath('1.votes_count', 2)
            ->assertJsonMissingPath('data');
    }

    public function test_creating_a_poll_forwards_a_created_lifecycle_event_to_the_relay(): void
    {
        config()->set('services.realtime.webhook_url', 'http://realtime.test/events/poll-updated');
        Http::fake([
            'http://realtime.test/events/poll-updated' => Http::response(['delivered' => 1], 202),
        ]);
        $user = User::factory()->create();
        $token = $user->createToken('feature-test')->plainTextToken;

        $this->withToken($token)->postJson('/api/polls', [
            'title' => 'Enquete publicada agora',
            'duration_minutes' => 30,
            'options' => [
                ['label' => 'Sim'],
                ['label' => 'Não'],
            ],
        ])->assertCreated();

        Http::assertSent(function (ClientRequest $request): bool {
            return $request->method() === 'POST'
                && $request->url() === 'http://realtime.test/events/poll-updated'
                && $request['change_type'] === 'created'
                && $request['poll']['title'] === 'Enquete publicada agora'
                && $request['poll']['is_closed'] === false
                && $request['poll']['options'][0]['votes_count'] === 0;
        });
    }

    public function test_the_scheduler_forwards_a_closed_lifecycle_event_to_the_relay(): void
    {
        $poll = Poll::factory()->create(['closes_at' => now()->subMinute()]);
        config()->set('services.realtime.webhook_url', 'http://realtime.test/events/poll-updated');
        Http::fake([
            'http://realtime.test/events/poll-updated' => Http::response(['delivered' => 1], 202),
        ]);

        $this->artisan('polls:close-expired')->assertSuccessful();

        Http::assertSent(function (ClientRequest $request) use ($poll): bool {
            return $request->method() === 'POST'
                && $request->url() === 'http://realtime.test/events/poll-updated'
                && $request['change_type'] === 'closed'
                && $request['poll_id'] === $poll->id
                && $request['poll']['is_closed'] === true;
        });
    }
}
