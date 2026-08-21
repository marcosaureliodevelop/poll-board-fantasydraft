<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VoteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'voter_key' => $this->header('X-Voter-Id'),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'option_id' => ['required', 'integer', 'exists:poll_options,id'],
            'voter_key' => ['required', 'uuid'],
        ];
    }

    public function voterKey(): string
    {
        return (string) $this->validated('voter_key');
    }
}
