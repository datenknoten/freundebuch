<?php

declare(strict_types=1);

namespace Freundebuch\DAV\Auth;

use Sabre\DAV\Auth\Plugin as AuthPlugin;
use Sabre\DAV\Exception\NotFound;
use Sabre\DAV\Server;
use Sabre\DAV\ServerPlugin;
use Sabre\HTTP\RequestInterface;

/**
 * Answers 404 for every path below another user's principal or address
 * books, before the ACL plugin sees the request.
 *
 * sabre's ACL plugin does not privilege-check REPORT, and the Sync plugin
 * checks nothing, so a sync-collection REPORT on someone else's address book
 * returned that user's change log. A PROPFIND on a foreign address book
 * answered 403 while an unknown email answered 404, which told an app
 * password holder which email addresses have an account. With this guard,
 * foreign and unknown users look the same.
 */
final class OwnPrincipalGuardPlugin extends ServerPlugin
{
    /** First path segments whose second segment names a user. */
    private const USER_SCOPED_ROOTS = ['addressbooks', 'principals'];

    private ?Server $server = null;

    public function __construct(private readonly AuthPlugin $authPlugin)
    {
    }

    public function getPluginName(): string
    {
        return 'own-principal-guard';
    }

    public function initialize(Server $server): void
    {
        $this->server = $server;
        // After sabre's auth plugin (10), so the current principal is known,
        // and before the ACL plugin (20), so a foreign node never reaches the
        // ACL's 403.
        $server->on('beforeMethod:*', [$this, 'beforeMethod'], 15);
    }

    public function beforeMethod(RequestInterface $request): void
    {
        if ($this->server === null) {
            return;
        }

        $segments = explode('/', trim($this->server->getRequestUri(), '/'));
        if (count($segments) < 2 || !in_array($segments[0], self::USER_SCOPED_ROOTS, true)) {
            return;
        }

        // Without a principal the ACL plugin answers 401 on its own; a 404
        // here would hide the authentication challenge from the client.
        $principal = $this->authPlugin->getCurrentPrincipal();
        if ($principal === null) {
            return;
        }

        // Server::getRequestUri() is already decoded; a second decode would
        // compare a different name than the one the tree resolves.
        $requestedUser = strtolower($segments[1]);
        $currentUser = strtolower(basename($principal));
        if ($requestedUser !== $currentUser) {
            throw new NotFound('Not found');
        }
    }
}
