<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Poll extends Model
{
    use HasFactory;

    /** @var list<string> */
    protected $fillable = ['title', 'closes_at'];

    /** @var array<string, string> */
    protected $casts = [
        'results_version' => 'integer',
        'closes_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    public function isClosed(): bool
    {
        return $this->closed_at !== null
            || ($this->closes_at !== null && $this->closes_at->isPast());
    }

    public function options(): HasMany
    {
        return $this->hasMany(PollOption::class)->orderBy('position');
    }

    public function votes(): HasMany
    {
        return $this->hasMany(Vote::class);
    }
}
