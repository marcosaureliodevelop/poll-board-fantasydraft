<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePollRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $options = $this->input('options');

        $this->merge([
            'title' => is_string($this->input('title')) ? trim($this->input('title')) : $this->input('title'),
            'duration_minutes' => $this->input('duration_minutes'),
            'options' => is_array($options)
                ? array_map(
                    static fn (mixed $option): mixed => is_array($option) && is_string($option['label'] ?? null)
                        ? [...$option, 'label' => trim($option['label'])]
                        : $option,
                    $options,
                )
                : $options,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:150'],
            'duration_minutes' => ['required', 'integer', 'min:1', 'max:10080'],
            'options' => ['required', 'array', 'min:2', 'max:10'],
            'options.*' => ['required', 'array:label'],
            'options.*.label' => ['required', 'string', 'max:100', 'distinct'],
        ];
    }
}
