<?php

declare(strict_types=1);

namespace Freundebuch\DAV\Tests\VCard;

use Freundebuch\DAV\VCard\PublicAddressResolver;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

class PublicAddressResolverTest extends TestCase
{
    #[Test]
    #[DataProvider('nonPublicAddresses')]
    public function refusesNonPublicAddresses(string $address): void
    {
        $this->assertNull(PublicAddressResolver::resolve($address));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function nonPublicAddresses(): array
    {
        return [
            'loopback' => ['127.0.0.1'],
            'private' => ['10.0.0.1'],
            'cloud metadata' => ['169.254.169.254'],
            'carrier-grade NAT' => ['100.64.1.1'],
            'IPv6 loopback' => ['::1'],
            'bracketed IPv6 loopback' => ['[::1]'],
            'unique local' => ['fd00::1'],
            'IPv4-mapped private' => ['::ffff:10.0.0.1'],
        ];
    }

    #[Test]
    public function passesAPublicAddressThrough(): void
    {
        $this->assertSame('93.184.215.14', PublicAddressResolver::resolve('93.184.215.14'));
    }

    #[Test]
    public function refusesAHostThatDoesNotResolve(): void
    {
        $this->assertNull(PublicAddressResolver::resolve('does-not-exist.invalid'));
    }
}
