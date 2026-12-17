<?php

namespace App\Http\Controllers;

use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\Request;

abstract class Controller
{
    use AuthorizesRequests;

    /**
     * Page size requested by the client, clamped to [1, 100]. Without a cap a
     * single request could ask for an arbitrary page size and pull a whole
     * table in one response.
     */
    protected function perPage(Request $request, int $default = 20, int $max = 100): int
    {
        return max(1, min($max, $request->integer('per_page', $default)));
    }
}
