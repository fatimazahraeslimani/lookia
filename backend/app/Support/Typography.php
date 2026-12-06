<?php

namespace App\Support;

/**
 * House typography: LOOKIA never shows the em dash (U+2014). Text produced outside our code
 * (AI captions, provider error messages) goes through here before it is stored or displayed.
 * The character is written as an escape so this source file stays free of it too.
 */
class Typography
{
    private const EM_DASH = "\u{2014}";

    public static function withoutEmDash(?string $text): ?string
    {
        if ($text === null || ! str_contains($text, self::EM_DASH)) {
            return $text;
        }
        // Dash used as a list bullet at the start of a line
        $text = preg_replace('/^(\h*)\x{2014}\h*/mu', '$1- ', $text);
        // Dash right before closing punctuation or at the end of a line: simply dropped
        $text = preg_replace('/\h*\x{2014}\h*(?=[.,)\]"]|$)/mu', '', $text);
        // Before French "high" punctuation (! ? : ; ») the usual space is kept
        $text = preg_replace('/\h*\x{2014}\h*(?=[!?:;»])/u', ' ', $text);
        // Dash between two clauses: becomes a comma
        return preg_replace('/\h*\x{2014}\h*/u', ', ', $text);
    }
}
