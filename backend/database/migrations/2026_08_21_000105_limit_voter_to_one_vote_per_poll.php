<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('votes', function (Blueprint $table): void {
            $table->dropUnique('votes_poll_option_voter_key_unique');
            $table->unique(
                ['poll_id', 'voter_key'],
                'votes_poll_voter_key_unique',
            );
        });
    }

    public function down(): void
    {
        Schema::table('votes', function (Blueprint $table): void {
            $table->dropUnique('votes_poll_voter_key_unique');
            $table->unique(
                ['poll_id', 'poll_option_id', 'voter_key'],
                'votes_poll_option_voter_key_unique',
            );
        });
    }
};
