<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('polls', function (Blueprint $table): void {
            $table->timestampTz('closes_at')->nullable()->index()->after('results_version');
            $table->timestampTz('closed_at')->nullable()->after('closes_at');
        });
    }

    public function down(): void
    {
        Schema::table('polls', function (Blueprint $table): void {
            $table->dropIndex(['closes_at']);
            $table->dropColumn(['closes_at', 'closed_at']);
        });
    }
};
