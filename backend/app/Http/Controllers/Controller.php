<?php

namespace App\Http\Controllers;

use Illuminate\Routing\Controller as BaseController;

abstract class Controller extends BaseController
{
    // Intentionally small base controller; endpoint-specific behavior lives in Api controllers.
}
