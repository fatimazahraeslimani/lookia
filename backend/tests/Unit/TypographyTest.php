<?php

namespace Tests\Unit;

use App\Support\Typography;
use PHPUnit\Framework\TestCase;

class TypographyTest extends TestCase
{
    private const D = "\u{2014}"; // em dash, written as an escape so the source stays free of it

    public function test_em_dash_between_clauses_becomes_a_comma(): void
    {
        $this->assertSame('Robe en lin, le style qui fait la différence.', Typography::withoutEmDash('Robe en lin '.self::D.' le style qui fait la différence.'));
        $this->assertSame('Lin, soie', Typography::withoutEmDash('Lin'.self::D.'soie'));
    }

    public function test_em_dash_before_punctuation_or_line_end_is_dropped_and_bullets_become_hyphens(): void
    {
        $this->assertSame('Nouveauté !', Typography::withoutEmDash('Nouveauté '.self::D.' !'));
        $this->assertSame("- coton\n- lin", Typography::withoutEmDash(self::D." coton\n".self::D.' lin'));
        $this->assertSame('Fin', Typography::withoutEmDash('Fin '.self::D));
    }

    public function test_text_without_em_dash_is_untouched(): void
    {
        $this->assertSame('Prix : 299 DH - stock 3', Typography::withoutEmDash('Prix : 299 DH - stock 3'));
        $this->assertNull(Typography::withoutEmDash(null));
    }
}
