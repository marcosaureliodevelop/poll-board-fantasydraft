<?php

use App\Http\Controllers\Api\PollController;
use Illuminate\Support\Facades\Route;

/*
 * Token-authenticated API. Responses are plain JSON objects (no `data` wrapper).
 */
Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('/polls', [PollController::class, 'index'])->name('polls.index');
    Route::post('/polls', [PollController::class, 'store'])->name('polls.store');
    Route::get('/polls/{poll}', [PollController::class, 'show'])->name('polls.show');
    Route::post('/polls/{poll}/vote', [PollController::class, 'vote'])->name('polls.vote');
});
