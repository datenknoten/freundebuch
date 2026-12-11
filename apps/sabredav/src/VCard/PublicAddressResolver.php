<?php

declare(strict_types=1);

namespace Freundebuch\DAV\VCard;

/**
 * Resolves a host for an outbound request and refuses it unless every
 * address is public.
 *
 * Photo URLs come from user data, so without this check a PHOTO value such
 * as http://169.254.169.254/ or http://127.0.0.1:3000/ makes the SabreDAV
 * container probe internal services. The caller pins the connection to the
 * returned address (CURLOPT_RESOLVE), so a second DNS answer cannot redirect
 * it.
 */
final class PublicAddressResolver
{
    /**
     * @return string|null The first address to connect to, or null when the
     *                     host does not resolve or any address is not public
     */
    public static function resolve(string $host): ?string
    {
        $literal = trim($host, '[]');
        if (filter_var($literal, FILTER_VALIDATE_IP) !== false) {
            return self::isPublic($literal) ? $literal : null;
        }

        $addresses = gethostbynamel($host) ?: [];
        $records = @dns_get_record($host, DNS_AAAA) ?: [];
        foreach ($records as $record) {
            if (isset($record['ipv6']) && is_string($record['ipv6'])) {
                $addresses[] = $record['ipv6'];
            }
        }

        if ($addresses === []) {
            return null;
        }
        foreach ($addresses as $address) {
            if (!self::isPublic($address)) {
                return null;
            }
        }

        return $addresses[0];
    }

    /**
     * FILTER_FLAG_GLOBAL_RANGE (PHP 8.2+) rejects private, reserved,
     * loopback, link-local and carrier-grade NAT ranges. IPv4-mapped IPv6
     * addresses are checked by their IPv4 part.
     */
    private static function isPublic(string $address): bool
    {
        if (preg_match('/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i', $address, $matches) === 1) {
            $address = $matches[1];
        }

        return filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) !== false;
    }
}
