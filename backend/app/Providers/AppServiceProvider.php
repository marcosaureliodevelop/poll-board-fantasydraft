<?php

namespace App\Providers;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // API resources should serialize as the resource itself, never as {"data": ...}.
        JsonResource::withoutWrapping();

        Model::preventLazyLoading(! $this->app->isProduction());
    }
}
