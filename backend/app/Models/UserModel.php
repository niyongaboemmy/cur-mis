<?php

declare(strict_types=1);

namespace App\Models;

/**
 * User model.
 *
 * Handles database interactions for the 'users' table.
 */
class UserModel extends BaseModel
{
    protected string $table = 'users';

    protected array $fillable = [
        'username',
        'full_name',
        'email',
        'phone',
        'photo',
        'password',
        'role_id',
        'is_active',
        'is_applicant',
        'must_change_pw',
        'reset_token',
        'reset_token_expires_at',
        'otp_code',
        'otp_expires_at',
        'otp_attempts',
        'otp_locked_until',
    ];

    /**
     * Columns to strip from every returned row when using hideFields().
     */
    protected array $hidden = [
        'password',
        'reset_token',
        'reset_token_expires_at',
        'otp_code',
        'otp_expires_at',
        'otp_attempts',
        'otp_locked_until',
    ];

    /**
     * Save a password reset token for a user.
     */
    public function saveResetToken(int|string $userId, string $token, string $expiresAt): bool
    {
        return $this->update($userId, [
            'reset_token'            => $token,
            'reset_token_expires_at' => $expiresAt,
        ]) > 0;
    }

    /**
     * Find a user by their reset token.
     * Returns the raw row including hidden fields.
     */
    public function findByResetToken(string $token): array|false
    {
        return $this->findBy('reset_token', $token);
    }

    /**
     * Clear the reset token for a user (e.g., after successful reset).
     */
    public function clearResetToken(int|string $userId): bool
    {
        return $this->update($userId, [
            'reset_token'            => null,
            'reset_token_expires_at' => null,
        ]) > 0;
    }

    /**
     * Save an OTP for a user.
     *
     * $resetAttempts must be true ONLY after the password was verified (login). Resend and forgot-password are unauthenticated: if they
     * reset the counter, each request would buy five fresh guesses. Callers
     * must also check activeOtpLockUntil() first; this method never clears
     * otp_locked_until.
     */
    public function saveOtp(int|string $userId, string $code, string $expiresAt, bool $resetAttempts = false): bool
    {
        $data = [
            'otp_code'       => $code,
            'otp_expires_at' => $expiresAt,
        ];
        if ($resetAttempts) {
            $data['otp_attempts'] = 0;
        }

        return $this->update($userId, $data) > 0;
    }

    /**
     * Record one wrong code against the current OTP. Returns the new count.
     * Done as a single UPDATE so concurrent guesses cannot lose increments.
     */
    public function incrementOtpAttempts(int|string $userId): int
    {
        $db = \Core\Database::getInstance();
        $db->execute(
            'UPDATE `users` SET `otp_attempts` = LEAST(`otp_attempts` + 1, 255) WHERE `id` = ?',
            [$userId]
        );
        $row = $db->fetchOne('SELECT `otp_attempts` FROM `users` WHERE `id` = ? LIMIT 1', [$userId]);

        return (int)($row['otp_attempts'] ?? 0);
    }

    /**
     * Burn the current OTP after too many wrong codes and lock issuing and
     * verifying until $lockedUntil. The code is cleared so it can never match,
     * even after the lock expires.
     */
    public function lockOtp(int|string $userId, string $lockedUntil): bool
    {
        return $this->update($userId, [
            'otp_code'         => null,
            'otp_expires_at'   => null,
            'otp_locked_until' => $lockedUntil,
        ]) > 0;
    }

    /**
     * Returns the lock expiry (Y-m-d H:i:s) when the account is locked, or
     * null when it is not. Reads the raw row, so the hidden column is visible.
     */
    public function activeOtpLockUntil(array $userRow): ?string
    {
        $until = $userRow['otp_locked_until'] ?? null;
        if (!is_string($until) || $until === '') {
            return null;
        }

        return strtotime($until) > time() ? $until : null;
    }

    /**
     * Find a user by their email for OTP verification.
     * Returns raw row.
     */
    public function findForOtp(string $email): array|false
    {
        return $this->findBy('email', $email);
    }

    /**
     * Clear OTP for a user after a successful verification. Also resets the
     * attempt counter and any expired lock.
     */
    public function clearOtp(int|string $userId): bool
    {
        return $this->update($userId, [
            'otp_code'         => null,
            'otp_expires_at'   => null,
            'otp_attempts'     => 0,
            'otp_locked_until' => null,
        ]) > 0;
    }
}
