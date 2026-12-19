<?php

declare(strict_types=1);

namespace App\Helpers;


/**
 * Renders the official CUR student transcript as HTML / PDF.
 *
 * The layout reproduces the printed transcript the registry issues, sheet for
 * sheet: **one page per level of study**, each carrying its own module table,
 * its own totals, and its own weighted average / grade / decision. A student
 * who has marks at levels 1–4 gets a four-page PDF, not one long table — the
 * registrar signs and stamps each sheet separately.
 *
 * Per page:
 *   - Catholic University of Rwanda letterhead (painted by {@see PdfLayout})
 *   - Surname / Other names / Reg # · Faculty / Department / Option / Level
 *   - Modules table: No · code · title · credits · marks/100 · credit point · grade
 *   - TOTAL row, then weighted average / grade / decision beside the grading key
 *   - Registrar sign-off and the university motto
 *
 * The grading key is generated from the configured scale rather than hardcoded.
 * It used to print a fixed A–E ladder while the GRADE column was filled from
 * `grading_scales`, so a transcript could show a "B+" the key did not explain.
 * Both now read {@see GradingScale::displayBands()}, which folds the scale's
 * sub-bands into whole letters — CUR awards A/B/C/D/E, never a B+.
 */
class TranscriptPdf
{
    /** Body type for the whole document — the registry's house style. */
    private const FONT_STACK = '"Times New Roman", Times, "Times-Roman", serif';
    private const FONT_SIZE  = '10pt';

    /**
     * @param array<string,mixed>             $student
     * @param array<int,array<string,mixed>>  $rows  every graded module, any level
     * @param array{code:string,url:string,issued_on:string}|null $verification
     *        from {@see \App\Services\TranscriptVerificationService::issue()}; when
     *        given, every sheet carries the QR code that verifies it
     * @param bool $studentCopy  true for the student's own download: a diagonal
     *                           "student copy, not official" mark is printed on
     *                           every sheet. The registry's copies stay clean.
     */
    public static function buildHtml(array $student, array $rows, ?array $verification = null, bool $studentCopy = false): string
    {
        $groups   = self::groupByLevel($rows);
        $mark     = $studentCopy ? self::watermarkHtml((string)($student['regnumber'] ?? '')) : '';

        if (!$groups) {
            $pages = self::pageHtml(
                self::bioHtml($student, self::levelLine(null)),
                '',
                self::closingHtml('', '', $verification),
                true,
                false,
                $mark
            );
        } else {
            $pages    = '';
            $lastKey  = array_key_last($groups);
            foreach ($groups as $key => $list) {
                $totals = self::levelTotals($list);
                $isLast = $key === $lastKey;
                $sheet  = self::sheetInfo($list);
                $pages .= self::pageHtml(
                    self::bioHtml($student, self::levelLine($sheet['level'], $sheet['sems'])),
                    self::tableHtml($list, $totals),
                    self::closingHtml(
                        self::summaryHtml($totals),
                        self::semesterNote($sheet['sems']),
                        $verification,
                    ),
                    false,
                    !$isLast,
                    $mark
                );
            }
        }

        $reg = htmlspecialchars((string)($student['regnumber'] ?? ''));
        $css = self::css();

        return <<<HTML
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Academic Transcript — {$reg}</title>
<style>{$css}</style></head><body>
{$pages}
</body></html>
HTML;
    }

    public static function stream(string $html, string $filename): void
    {
        if (class_exists('\\Dompdf\\Dompdf')) {
            $prev = error_reporting();
            error_reporting($prev & ~E_DEPRECATED & ~E_USER_DEPRECATED);
            try {
                $options = new \Dompdf\Options();
                $options->set('isHtml5ParserEnabled', true);
                $options->set('isRemoteEnabled', false);
                // DOMPDF ships no "Times New Roman" metrics — the CSS stack
                // falls through to its bundled `times`, and so must the default
                // used for any element the stack somehow misses.
                $options->set('defaultFont', 'times');
                $dompdf = new \Dompdf\Dompdf($options);
                $dompdf->loadHtml($html);
                $dompdf->setPaper('A4', 'portrait');
                $dompdf->render();
                PdfLayout::stampHeader($dompdf);
                $dompdf->stream($filename, ['Attachment' => true]);
            } finally {
                error_reporting($prev);
            }
            exit;
        }
        // Fallback — printable HTML
        header('Content-Type: text/html; charset=utf-8');
        header('Content-Disposition: inline; filename="' . $filename . '"');
        echo $html;
        exit;
    }

    /* ── page assembly ─────────────────────────────────────────────────── */

    /**
     * The student-copy mark. Sits first in the sheet so it paints underneath the
     * letterhead and the table, and it is positioned absolutely so it never
     * moves the layout.
     */
    private static function watermarkHtml(string $reg): string
    {
        $reg  = htmlspecialchars($reg);
        $date = date('d-m-Y');

        return <<<HTML
<div class="watermark">
    <span class="wm-main">STUDENT COPY</span><br>
    <span class="wm-sub">NOT AN OFFICIAL TRANSCRIPT</span><br>
    <span class="wm-sub">{$reg} · {$date}</span>
  </div>
HTML;
    }

    private static function pageHtml(
        string $bio,
        string $table,
        string $closing,
        bool $empty = false,
        bool $break = false,
        string $mark = ''
    ): string {
        $header = PdfLayout::headerHtml();
        $brk    = $break ? ' brk' : '';
        $body   = $empty
            ? '<p class="none">No marks have been recorded for this student yet.</p>'
            : $table;

        return <<<HTML
<div class="page{$brk}">
  {$mark}
  {$header}
  <h1 class="doc-title">ACADEMIC TRANSCRIPT</h1>

  <section class="bio">{$bio}</section>

  {$body}

  {$closing}
</div>
HTML;
    }

    /**
     * Everything under the table, in the three columns the printed form uses:
     * the level's result on the left, "Grading System:" as a heading of its own
     * in the middle, and the grading bands on the right with the semester
     * footnote hanging below them.
     *
     * The gap the middle column leaves is where the registrar's stamp lands on
     * the signed copy, which is why the bands sit far right rather than beside
     * the results.
     */
    private static function closingHtml(string $summary, string $note, ?array $verification = null): string
    {
        $legend  = self::legendHtml();
        $signoff = self::signoffHtml($verification);

        return <<<HTML
  <div class="closing">
    <table class="closing-grid"><tr>
      <td class="c1">{$summary}</td>
      <td class="c2"><div class="legend-title">Grading System:</div></td>
      <td class="c3">{$legend}{$note}</td>
    </tr></table>

    {$signoff}
    <div class="motto">Audi et Aude</div>
  </div>
HTML;
    }

    /**
     * The identity block above the table: three rows on the left, four on the
     * right, with LEVEL as the right column's last row rather than a line of
     * its own — that is where the printed form puts it, and it keeps the two
     * columns reading as one block.
     */
    private static function bioHtml(array $student, string $levelLine): string
    {
        $surname = htmlspecialchars(strtoupper(trim((string)($student['lname'] ?? ''))));
        $names   = htmlspecialchars(strtoupper(trim((string)($student['fname'] ?? ''))));
        $reg     = htmlspecialchars(trim((string)($student['regnumber'] ?? '')));
        $dept    = htmlspecialchars(trim((string)($student['dep_name'] ?? ''))) ?: '—';
        $option  = htmlspecialchars(trim((string)($student['option_name'] ?? ''))) ?: '—';

        // The label on the printed form is "FACULTY OF", and `faculty.fac_name`
        // is stored as "Faculty of Education" — printing both gives "FACULTY OF
        // FACULTY OF EDUCATION".
        $faculty = trim((string)($student['fac_name'] ?? ''));
        $faculty = (string)preg_replace('/^faculty\s+of\s+/i', '', $faculty);
        $faculty = htmlspecialchars(strtoupper($faculty)) ?: '—';

        // Many programmes carry the department's own name as their option
        // ("Bachelor of science in food processing" twice); print it once.
        $optionRow = self::optionRepeatsDepartment($student)
            ? ''
            : "\n      <div class=\"row\">Option: {$option}</div>";

        return <<<HTML
    <div class="col col-l">
      <div class="row nowrap">SURNAME: {$surname}</div>
      <div class="row nowrap">OTHER NAMES: {$names}</div>
      <div class="row nowrap">REGISTRATION NUMBER: {$reg}</div>
    </div>
    <div class="col col-r">
      <div class="row">FACULTY OF {$faculty}</div>
      <div class="row">DEPARTMENT: {$dept}</div>{$optionRow}
      <div class="row">{$levelLine}</div>
    </div>
HTML;
    }

    /** True when the option has the same name as the department (case and spacing ignored). */
    private static function optionRepeatsDepartment(array $student): bool
    {
        $norm = static fn ($v): string => strtolower(trim((string)preg_replace('/\s+/u', ' ', (string)$v)));
        $dept = $norm($student['dep_name'] ?? '');
        return $dept !== '' && $dept === $norm($student['option_name'] ?? '');
    }

    /**
     * One module row as printed, unescaped. Shared by the PDF table and the
     * verification snapshot so both always carry the same values.
     *
     * @param  array<string,mixed> $r
     * @return array{code:string,title:string,credits:int,marks:string,credit_point:string,grade:string}
     */
    private static function rowCells(array $r): array
    {
        // The mark prints exactly as recorded (two decimals at most, trailing
        // zeros dropped: 78.70 → 78.7, 79.00 → 79) and the credit point is
        // credits × that printed mark, so every row multiplies out on paper.
        // Rounding the mark to a whole number would not: 20 credits × "79"
        // read 1580 beside a credit point of 1574. A curriculum gap prints 0 /
        // 0 and counts as 0 in the TOTAL row.
        $cents     = self::markCents($r);
        $notMarked = !empty($r['not_marked']);
        $credits   = (int)($r['module_credits'] ?? 0);

        return [
            'code'         => (string)($r['module_code'] ?? ''),
            'title'        => (string)($r['module_name'] ?? ''),
            'credits'      => $credits,
            'marks'        => $cents !== null ? self::num($cents / 100) : ($notMarked ? '0' : '—'),
            'credit_point' => $cents !== null ? self::num($credits * $cents / 100) : ($notMarked ? '0' : '—'),
            // The API already grades from the scale in whole letters; a row
            // carrying a stored "B+" straight from `module_marks` is normalised
            // here too, so no path can print a suffix onto the signed form.
            'grade'        => GradingScale::normalize((string)($r['grade'] ?? '')) ?? '—',
        ];
    }

    private static function tableHtml(array $rows, array $totals): string
    {
        $body = '';
        foreach ($rows as $i => $r) {
            $n       = $i + 1;
            $c       = self::rowCells($r);
            $code    = htmlspecialchars($c['code']);
            $title   = htmlspecialchars($c['title']);
            $credits = $c['credits'];
            $marks   = htmlspecialchars($c['marks']);
            $cp      = htmlspecialchars($c['credit_point']);
            $grade   = htmlspecialchars($c['grade']);

            // The row number sits left in its column on the printed form, not
            // centred like the marks.
            $body .= "<tr>
                <td>{$n}</td>
                <td class=\"code\">{$code}</td>
                <td>{$title}</td>
                <td class=\"num\">{$credits}</td>
                <td class=\"num\">{$marks}</td>
                <td class=\"num\">{$cp}</td>
                <td class=\"num\">{$grade}</td>
            </tr>";
        }

        $credits = (int)$totals['credits'];
        $cp      = self::num((float)$totals['credit_points']);
        $avg     = $totals['weighted_average'] !== null
            ? number_format((float)$totals['weighted_average'], 2) . ' %'
            : '—';

        // Headers sit left in every column on the printed form, including the
        // numeric ones whose values are centred beneath them.
        return <<<HTML
  <table class="grid">
    <thead>
      <tr>
        <th>No</th>
        <th>MODULE CODE</th>
        <th>MODULE TITLE</th>
        <th>NUMBER OF CREDITS</th>
        <th>MARKS/100</th>
        <th>CREDIT POINT</th>
        <th>GRADE</th>
      </tr>
    </thead>
    <tbody>
      {$body}
      <tr class="totals">
        <td colspan="3">TOTAL</td>
        <td class="num">{$credits}</td>
        <td class="num">{$avg}</td>
        <td class="num">{$cp}</td>
        <td></td>
      </tr>
    </tbody>
  </table>
HTML;
    }

    private static function summaryHtml(array $totals): string
    {
        $avg = $totals['weighted_average'] !== null
            ? number_format((float)$totals['weighted_average'], 2) . ' %'
            : '—';
        $grade    = htmlspecialchars((string)($totals['grade_label'] ?? '—'));
        $decision = htmlspecialchars((string)($totals['decision'] ?? '—'));

        return "<div class=\"row\">Weighted Average: {$avg}</div>
                <div class=\"row\">Grade: {$grade}</div>
                <div class=\"row\">Decision: {$decision}</div>";
    }

    /**
     * The grading key, built from the bands the registry has configured, folded
     * to whole letters. Set as "A= Very Good (80-100%)" — the form closes the
     * letter up against its equals sign.
     */
    private static function legendHtml(): string
    {
        $items = '';
        foreach (GradingScale::displayBands() as $b) {
            $grade = htmlspecialchars((string)($b['grade'] ?? ''));
            $desc  = htmlspecialchars((string)($b['description'] ?? ''));
            $min   = self::num($b['min_marks'] ?? 0);
            $max   = self::num($b['max_marks'] ?? 100);
            $items .= "<div class=\"row\">{$grade}= {$desc} ({$min}-{$max}%)</div>";
        }
        return $items;
    }

    /**
     * Registrar sign-off, with the verification QR beside it when the sheet has
     * one. Side by side rather than stacked: the QR is about as tall as the
     * three sign-off lines, so a sheet that fitted one page still does.
     */
    private static function signoffHtml(?array $verification = null): string
    {
        $registrar = htmlspecialchars(Signatories::academicRegistrar());
        $issueLoc  = htmlspecialchars(self::issueLocation());
        // The verification record and the printed sheet must show the same day.
        $issueDate = isset($verification['issued_on'])
            ? date('d-m-y', (int)strtotime((string)$verification['issued_on']))
            : date('d-m-y');

        $sign = "<div>{$registrar}</div>
                  <div>Academic Registrar</div>
                  <div class=\"issued\">Issued at {$issueLoc} {$issueDate}</div>";

        $qr = $verification !== null ? QrImage::dataUri((string)$verification['url']) : null;
        if ($qr === null) {
            return "<section class=\"signoff\">{$sign}</section>";
        }

        return "<table class=\"signoff\"><tr>
                  <td class=\"sign\">{$sign}</td>
                  <td class=\"verify\"><img class=\"verify-qr\" src=\"{$qr}\" alt=\"Verification QR code\" /></td>
                </tr></table>";
    }

    private static function issueLocation(): string
    {
        return getenv('TRANSCRIPT_ISSUE_LOCATION') ?: 'TABA';
    }

    /* ── verification snapshot ─────────────────────────────────────────── */

    /**
     * What the transcript prints, as data: the identity block and every sheet
     * with its modules and totals, built by the same helpers as the PDF. Stored
     * when the PDF is issued and shown on the public verification page, so a
     * verifier can compare the paper with the record line by line.
     *
     * @param  array<string,mixed>            $student
     * @param  array<int,array<string,mixed>> $rows
     * @return array<string,mixed>
     */
    public static function snapshot(array $student, array $rows): array
    {
        $sheets = [];
        foreach (self::groupByLevel($rows) as $list) {
            $totals = self::levelTotals($list);
            $info   = self::sheetInfo($list);
            $sheets[] = [
                'level'   => html_entity_decode(self::levelLine($info['level'], $info['sems'])),
                'modules' => array_values(array_map(static fn (array $r): array => self::rowCells($r), $list)),
                'totals'  => [
                    'credits'          => (int)$totals['credits'],
                    'credit_points'    => self::num((float)$totals['credit_points']),
                    'weighted_average' => $totals['weighted_average'] !== null
                        ? number_format((float)$totals['weighted_average'], 2)
                        : null,
                    'grade'            => $totals['grade_label'],
                    'decision'         => $totals['decision'],
                ],
            ];
        }

        return [
            'student' => [
                'surname'     => strtoupper(trim((string)($student['lname'] ?? ''))),
                'other_names' => strtoupper(trim((string)($student['fname'] ?? ''))),
                'regnumber'   => trim((string)($student['regnumber'] ?? '')),
                'faculty'     => trim((string)($student['fac_name'] ?? '')) ?: null,
                'department'  => trim((string)($student['dep_name'] ?? '')) ?: null,
                'option'      => self::optionRepeatsDepartment($student) ? null : (trim((string)($student['option_name'] ?? '')) ?: null),
            ],
            'registrar'    => Signatories::academicRegistrar(),
            'issued_place' => self::issueLocation(),
            'sheets'       => $sheets,
        ];
    }

    /* ── level grouping ────────────────────────────────────────────────── */

    /**
     * Split the marks into one sheet per catalogue level, lowest first.
     *
     * A sheet is one `levels` row — the same split the on-screen transcript
     * shows, so the PDF and the preview always agree. Catalogue rows such as
     * "Level 8 , Semester (1&2)" and "Level 8 , Semester (3&4)" are two sheets,
     * and "Level 9" is one. The sheet's number and semesters are read from its
     * name by {@see sheetInfo()}.
     *
     * Rows with no level are collected under `unclassified` and printed last on
     * a sheet of their own — the legacy import left a handful of modules
     * unclassified, and dropping them would silently shorten the transcript.
     *
     * @param  array<int,array<string,mixed>> $rows
     * @return array<string,array<int,array<string,mixed>>>
     */
    private static function groupByLevel(array $rows): array
    {
        $groups = [];
        foreach ($rows as $r) {
            $raw = $r['level'] ?? null;
            $key = ($raw === null || $raw === '') ? 'unclassified' : (string)(int)$raw;
            $groups[$key][] = $r;
        }

        // Order sheets by the level and semester their names state, not by the
        // catalogue id, which is assigned in insertion order.
        uksort($groups, static function (string $a, string $b) use ($groups): int {
            if ($a === 'unclassified') return 1;
            if ($b === 'unclassified') return -1;
            $x = self::sheetInfo($groups[$a]);
            $y = self::sheetInfo($groups[$b]);
            return [$x['level'] ?? 999, $x['sems'][0] ?? 999] <=> [$y['level'] ?? 999, $y['sems'][0] ?? 999];
        });

        // Within a sheet, the registrar's transcripts list the first
        // semester's modules before the second's — so order by the semester
        // the code carries, then by code so the result is stable. (The signed
        // copies are not consistently ordered inside a semester block: page 1
        // ascends by code, page 2 descends, which is manual entry order and
        // not reproducible from data. Code order is the deterministic choice;
        // populate `module_programs.module_order` if the registry wants an
        // explicit sequence instead.)
        foreach ($groups as &$list) {
            usort($list, static function (array $x, array $y): int {
                $sx = self::semesterDigit($x['module_code'] ?? '') ?? 9;
                $sy = self::semesterDigit($y['module_code'] ?? '') ?? 9;
                return $sx <=> $sy
                    ?: strcmp(
                        strtoupper((string)preg_replace('/\s+/', '', (string)($x['module_code'] ?? ''))),
                        strtoupper((string)preg_replace('/\s+/', '', (string)($y['module_code'] ?? '')))
                    );
            });
        }
        unset($list);

        return $groups;
    }

    /**
     * Totals for one sheet, computed from exactly what the rows print so the
     * TOTAL row can be checked with a calculator:
     *   - credits       = sum of the NUMBER OF CREDITS column, every row
     *   - credit points = sum of the CREDIT POINT column (credits × mark)
     *   - average       = credit points ÷ credits, to 2 decimals
     * A module with no mark yet counts as 0: its credits are in the total and it
     * adds nothing to the points, so 75, 0, 0, 0 averages over all four.
     *
     * Grade and decision are "Pending" while any module on the sheet has no
     * mark — an average that still counts outstanding modules as 0 cannot
     * award a grade or a promotion yet.
     *
     * Integer cents throughout: summing floats could print 10595.949999… as a
     * total one cent away from the column it adds up.
     *
     * @param array<int,array<string,mixed>> $rows
     */
    private static function levelTotals(array $rows): array
    {
        $credits = 0;
        $cents   = 0;   // credit points × 100
        $failed  = 0;
        $pending = false;

        foreach ($rows as $r) {
            $c        = (int)($r['module_credits'] ?? 0);
            $credits += $c;
            $mark     = self::markCents($r);
            if ($mark === null) {
                $pending = true;
                continue;
            }
            $cents += $c * $mark;
            if ($mark < GradingScale::PASS_MARK * 100) $failed++;
        }

        // Average in cents, rounded half up: intdiv(2n + d, 2d) = round(n / d).
        $avg = $credits > 0 ? intdiv(2 * $cents + $credits, 2 * $credits) / 100 : null;

        return [
            'credits'          => $credits,
            'credit_points'    => $cents / 100,
            'weighted_average' => $avg,
            'grade_label'      => $avg === null ? null
                : ($pending ? 'Pending' : (GradingScale::labelFor($avg) ?? '—')),
            'decision'         => $avg === null ? null
                : ($pending ? 'Pending'
                    : (($failed === 0 && $avg >= GradingScale::PASS_MARK) ? 'Promoted' : 'Repeat')),
        ];
    }

    /** The row's mark in hundredths (78.68 → 7868), or null when it has none. */
    private static function markCents(array $r): ?int
    {
        return $r['percentage'] !== null ? (int)round((float)$r['percentage'] * 100) : null;
    }

    /**
     * "LEVEL: 8 S1 & S2*" — the level this sheet covers, then the semesters it
     * spans. The level comes from the level the marks are filed under, so a
     * postgraduate diploma prints its own level (9 on one transcript, 8 on
     * another) rather than a constant. The env default only applies to rows
     * whose level could not be read.
     */
    /** @param array<int,int> $sems semester numbers this sheet covers */
    private static function levelLine(?int $level, array $sems = []): string
    {
        $num = $level !== null
            ? (string)$level
            : htmlspecialchars(getenv('TRANSCRIPT_QUALIFICATION_LEVEL') ?: '8');
        if (!$sems) return "LEVEL: {$num}";
        return "LEVEL: {$num} " . implode(' &amp; ', array_map(static fn ($s) => "S{$s}", $sems)) . '*';
    }

    /**
     * The level number and semesters one sheet covers, read from its rows.
     *
     * @param  array<int,array<string,mixed>> $list
     * @return array{level: ?int, sems: array<int,int>}
     */
    private static function sheetInfo(array $list): array
    {
        $level = null;
        $sems  = [];
        foreach ($list as $r) {
            $p      = self::levelParts($r);
            $level ??= $p['level'];
            foreach ($p['sems'] as $s) $sems[$s] = true;
        }
        $sems = array_keys($sems);
        sort($sems, SORT_NUMERIC);
        return ['level' => $level, 'sems' => $sems];
    }

    /**
     * Level number and semester numbers a row sits at, read from its level name
     * ("Level 8, Semester 3", "Level 8 , Semester (1&2)", "Year 2"). The level is
     * null when the name has none; the semesters are empty when it names none.
     *
     * The name comes from the row's `level_name` when the query supplied one,
     * otherwise from the `levels` catalogue via `level`.
     *
     * @param  array<string,mixed> $r
     * @return array{level: ?int, sems: array<int,int>}
     */
    private static function levelParts(array $r): array
    {
        $name = (string)($r['level_name'] ?? '');
        if ($name === '') {
            $name = LevelHelper::name($r['level'] ?? null);
        }
        $lvl = preg_match('/\b(?:level|year)\s*(\d+)/i', $name, $m) ? (int)$m[1] : null;

        // The semester list may be written "Semester 3", "Semester 3&4" or
        // "Semester (1&2)" — take every digit after the word, not just the first.
        $sems = [];
        if (preg_match('/\bsemesters?\s*\(?\s*([\d\s&,\-]+)/i', $name, $s)) {
            preg_match_all('/\d+/', $s[1], $d);
            $sems = array_map('intval', $d[0]);
        }
        return ['level' => $lvl, 'sems' => $sems];
    }

    /** @param array<int,int> $sems */
    private static function semesterNote(array $sems): string
    {
        if (!$sems) return '';
        $words = array_map(static fn ($s) => "Semester {$s}", $sems);
        $last  = array_pop($words);
        $text  = $words ? implode(', ', $words) . ' and ' . $last : $last;
        return "<div class=\"note row\">* {$text}</div>";
    }

    /**
     * Semester digit a module code carries: CUR codes read
     * <SUBJECT><level><?><semester><sequence>, so "STSK 1312" is level 1
     * semester 1 and "ENGS 1321" is level 1 semester 2. Null when the code
     * has no usable 4-digit block.
     */
    private static function semesterDigit(mixed $code): ?int
    {
        if (!preg_match('/(\d{4})/', (string)$code, $m)) return null;
        $d = (int)$m[1][2];
        return ($d === 1 || $d === 2) ? $d : null;
    }

    /**
     * A number as a human writes it, to two decimals at most: 79.00 → 79,
     * 78.70 → 78.7, 1219.95 → 1219.95. Never a thousands separator — credit
     * points print 1065, not 1,065, on the form.
     */
    private static function num(mixed $v): string
    {
        return rtrim(rtrim(number_format((float)$v, 2, '.', ''), '0'), '.');
    }

    /* ── styling ───────────────────────────────────────────────────────── */

    private static function css(): string
    {
        // A level's worth of modules, its totals, the grading key and the
        // sign-off all have to share one sheet, so the transcript reserves a
        // tighter letterhead band than the shared default and prints on A4 —
        // which is what `setPaper()` already asks for and what the registry
        // actually prints on. The shared `@page` hardcodes US Letter, 50pt
        // shorter, so the size is restated below to win the cascade.
        // 48px side margins = the 36pt {@see PdfLayout::stampHeader} insets the
        // letterhead by, so the table's edges line up with the letterhead rule
        // above it instead of running wider or narrower than the header.
        $pageCss = PdfLayout::pageCss(48, 24, 143);
        $font    = self::FONT_STACK;
        $size    = self::FONT_SIZE;

        return <<<CSS
{$pageCss}
@page { size: A4 portrait; }
* { box-sizing: border-box; }
/* `pageCss` pins every other document to a centred 6.5in column; the transcript
   table wants the full width between the page margins instead, so the width is
   released here. `width: auto` must come after `pageCss` to win the cascade. */
body { font-family: {$font}; font-size: {$size}; color: #000; margin: 0; width: auto; }

/* One sheet per level. The last page must not carry a break or DOMPDF emits a
   trailing blank page. */
.page { padding: 0; position: relative; }
.page.brk { page-break-after: always; }

/* Student copy: one diagonal block behind each sheet. Pale grey rather than a
   transparent colour, because DOMPDF's opacity support is partial. */
.watermark { position: absolute; top: 330pt; left: -13pt; width: 620pt; text-align: center; transform: rotate(-35deg); }
.watermark .wm-main { font-size: 40pt; font-weight: bold; color: #dedede; letter-spacing: 3pt; }
.watermark .wm-sub { font-size: 16pt; font-weight: bold; color: #e6e6e6; }

.doc-title { text-align: center; font-size: 14pt; font-weight: bold; margin: 0 0 8pt; }

/* The identity block is set bold throughout and well leaded on the printed
   form — it reads as a single heavy header, not as label/value pairs. It runs
   at the table's size, not the body's: at 10pt the registration number is wide
   enough to touch the Option value in the next column. */
.bio { width: 100%; margin-bottom: 8pt; font-size: 9pt; }
.bio .col { display: inline-block; vertical-align: top; }
.bio .col-l { width: 38%; }
.bio .col-r { width: 61%; }
/* Bold is set on the row itself — DOMPDF does not carry it into these
   inline-block columns from the section. */
.bio .row { padding: 3pt 0; font-weight: bold; }
/* Names and the reg number must stay on one line — the reg number is the field
   a verifier reads first, and a wrapped one reads as two fields. */
.bio .row.nowrap { white-space: nowrap; }

/* The table runs a size below the body text, as it does on the printed form,
   so the narrow MODULE TITLE column holds most titles to one or two lines. */
table.grid { width: 100%; border-collapse: collapse; margin-bottom: 8pt; font-size: 9pt; }
table.grid th, table.grid td { border: 1px solid #000; padding: 1.5pt 5pt; vertical-align: middle; line-height: 1.2; }
table.grid thead th { font-weight: bold; text-align: left; }
/* Headers stay left; only the values below them centre. */
table.grid td.num { text-align: center; }
table.grid tr.totals td { font-weight: bold; }
/* A wrapped "ENGS 1321" costs a whole extra line on an already tight sheet. */
table.grid td.code { white-space: nowrap; }

/* Column widths taken off the printed transcript, which gives MODULE TITLE far
   less room than a web table would and spends it on the numeric columns. */
table.grid th:nth-child(1) { width: 8.5%; }
table.grid th:nth-child(2) { width: 14%; }
table.grid th:nth-child(3) { width: 24.5%; }
table.grid th:nth-child(4) { width: 15%; }
table.grid th:nth-child(5) { width: 12%; }
table.grid th:nth-child(6) { width: 14.5%; }
table.grid th:nth-child(7) { width: 11.5%; }

/* Totals, grading key, sign-off and motto belong to the sheet above them. When
   a level runs long enough to push them off, they travel together rather than
   leaving the grading key severed halfway down its own list. */
.closing { page-break-inside: avoid; }

/* Result · "Grading System:" · bands, in thirds. The middle third carries only
   the heading; the empty space beneath it is where the registrar's stamp goes
   on the signed copy. A real table is used rather than inline-blocks so the
   three columns land on exact thirds regardless of markup whitespace. */
.closing-grid { width: 100%; border-collapse: collapse; margin-top: 4pt; }
.closing-grid td { vertical-align: top; border: none; padding: 0; font-size: 9pt; }
.closing-grid .c1 { width: 33%; }
.closing-grid .c2 { width: 33%; }
.closing-grid .c3 { width: 34%; }

/* Everything below the table is bold and leaded like the identity block. */
.closing .row { padding: 3pt 0; font-weight: bold; }
.legend-title { font-weight: bold; text-align: center; font-size: 11pt; }
/* The footnote hangs a clear line below the last band. */
.note { margin-top: 10pt; }

.signoff { margin-top: 16pt; font-size: 9pt; font-weight: bold; }
.signoff div { padding: 3pt 0; }
.signoff .issued { margin-top: 4pt; }

/* Sign-off with the verification QR beside it: registrar on the left, the QR
   on the right edge, both resting on the same baseline. */
table.signoff { width: 100%; border-collapse: collapse; }
table.signoff td { border: none; padding: 0; vertical-align: bottom; }
table.signoff td.sign { width: 50%; }
table.signoff td.verify { width: 50%; text-align: right; }
img.verify-qr { width: 20mm; height: 20mm; }

.motto { margin-top: 12pt; text-align: center; font-weight: bold; }
.none { text-align: center; padding: 20pt 0; }
CSS;
    }
}
