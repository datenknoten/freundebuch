<?php

declare(strict_types=1);

namespace Freundebuch\DAV\CardDAV;

use PDO;
use Sabre\CardDAV\Backend\AbstractBackend;
use Sabre\CardDAV\Backend\SyncSupport;
use Sabre\DAV\PropPatch;
use Freundebuch\DAV\VCard\Mapper;

/**
 * CardDAV backend for Freundebuch friends and read-only collective group cards.
 *
 * Implements full CardDAV support including sync-collection (RFC 6578).
 */
class FreundebuchCardDAVBackend extends AbstractBackend implements SyncSupport
{
    private const READ_ONLY_GROUP_CARD = 'Group cards are read-only; edit collectives in Freundebuch';

    private PDO $pdo;
    private Mapper $mapper;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
        $this->mapper = new Mapper($pdo);
    }

    /**
     * Returns the list of address books for a specific user.
     *
     * @param string $principalUri The principal URI
     * @return array List of address books
     */
    public function getAddressBooksForUser($principalUri): array
    {
        $email = basename($principalUri);

        $stmt = $this->pdo->prepare('
            SELECT u.id, u.external_id, bu.email
            FROM auth.users u
            JOIN auth."user" bu ON bu.id = u.external_id::text
            WHERE bu.email = lower(:email)
        ');
        $stmt->execute(['email' => $email]);
        $user = $stmt->fetch();

        if (!$user) {
            return [];
        }

        // Get current sync token
        $syncToken = $this->getSyncToken((int) $user['id']);

        // Each user has one address book
        return [
            [
                'id' => $user['id'],
                'uri' => 'friends',
                'principaluri' => $principalUri,
                '{DAV:}displayname' => 'Freundebuch Friends',
                '{' . \Sabre\CardDAV\Plugin::NS_CARDDAV . '}addressbook-description' =>
                    'Friends from Freundebuch',
                '{http://calendarserver.org/ns/}getctag' => $syncToken,
                '{http://sabredav.org/ns}sync-token' => $syncToken,
            ],
        ];
    }

    /**
     * Updates an address book's properties.
     */
    public function updateAddressBook($addressBookId, PropPatch $propPatch): void
    {
        // Address book properties are not editable
    }

    /**
     * Creates a new address book.
     */
    public function createAddressBook($principalUri, $url, array $properties): void
    {
        // Only one address book per user, creation not supported
        throw new \Sabre\DAV\Exception\NotImplemented(
            'Creating additional address books is not supported'
        );
    }

    /**
     * Deletes an address book.
     */
    public function deleteAddressBook($addressBookId): void
    {
        // Address book deletion not supported
        throw new \Sabre\DAV\Exception\NotImplemented(
            'Deleting the address book is not supported'
        );
    }

    /**
     * Returns all cards for a specific address book.
     *
     * @param mixed $addressBookId The address book ID (user_id)
     * @return array List of cards with metadata
     */
    public function getCards($addressBookId): array
    {
        // Epic 4: Filter out archived contacts (they shouldn't sync to CardDAV clients)
        $stmt = $this->pdo->prepare('
            SELECT external_id, updated_at
            FROM friends.friends
            WHERE user_id = :user_id
              AND deleted_at IS NULL
              AND archived_at IS NULL
        ');
        $stmt->execute(['user_id' => $addressBookId]);

        $cards = [];
        while ($row = $stmt->fetch()) {
            $cards[] = [
                'id' => $row['external_id'],
                'uri' => $row['external_id'] . '.vcf',
                'lastmodified' => strtotime($row['updated_at']),
                'etag' => '"' . md5($row['external_id'] . $row['updated_at']) . '"',
            ];
        }

        foreach ($this->fetchCollectives((int) $addressBookId) as $collective) {
            $cards[] = $this->groupCard($collective, $collective['external_id'] . '.vcf');
        }

        return $cards;
    }

    /**
     * Returns a specific card.
     *
     * @param mixed $addressBookId The address book ID (user_id)
     * @param string $cardUri The card URI (external_id.vcf)
     * @return array|false Card data or false if not found
     */
    public function getCard($addressBookId, $cardUri): array|false
    {
        $externalId = str_replace('.vcf', '', $cardUri);
        if (!self::isUuid($externalId)) {
            return false;
        }

        $friend = $this->mapper->getFriendByExternalId((int) $addressBookId, $externalId);

        if (!$friend) {
            $collectives = $this->fetchCollectives((int) $addressBookId, $externalId);
            if ($collectives === []) {
                return false;
            }

            return $this->groupCard($collectives[0], $cardUri);
        }

        $vcardData = $this->mapper->friendToVCard($friend);

        return [
            'id' => $friend['external_id'],
            'uri' => $cardUri,
            'carddata' => $vcardData,
            'lastmodified' => strtotime($friend['updated_at']),
            'etag' => '"' . md5($friend['external_id'] . $friend['updated_at']) . '"',
            'size' => strlen($vcardData),
        ];
    }

    /**
     * Returns multiple cards.
     *
     * @param mixed $addressBookId The address book ID
     * @param array $uris Card URIs to fetch
     * @return array List of card data
     */
    public function getMultipleCards($addressBookId, array $uris): array
    {
        $cards = [];
        foreach ($uris as $uri) {
            $card = $this->getCard($addressBookId, $uri);
            if ($card) {
                $cards[] = $card;
            }
        }
        return $cards;
    }

    /**
     * Creates a new card.
     *
     * @param mixed $addressBookId The address book ID (user_id)
     * @param string $cardUri The card URI
     * @param string $cardData vCard data
     * @return string|null ETag of created card
     */
    public function createCard($addressBookId, $cardUri, $cardData): ?string
    {
        $externalId = str_replace('.vcf', '', $cardUri);
        if (!self::isUuid($externalId)) {
            // external_id is a uuid column and the card URI is derived from it,
            // so a card we cannot address by the client's own URI is useless.
            throw new \Sabre\DAV\Exception\BadRequest('Card URI must be a UUID');
        }

        if ($this->mapper->isGroupVCard($cardData)) {
            throw new \Sabre\DAV\Exception\Forbidden(self::READ_ONLY_GROUP_CARD);
        }

        // getCard/getCards exclude archived and soft-deleted friends, so
        // SabreDAV's httpPut finds no node and falls through to createFile for
        // a card the client still holds. external_id is globally unique, so
        // the INSERT below would raise 23505 and surface as a 500. Answer 403
        // instead: the client drops the edit and picks up the `delete` change
        // the archive trigger already logged on its next sync. Deliberately
        // not user-scoped - the uniqueness that would break is global.
        $stmt = $this->pdo->prepare('SELECT 1 FROM friends.friends WHERE external_id = :external_id');
        $stmt->execute(['external_id' => $externalId]);
        if ($stmt->fetch() !== false) {
            throw new \Sabre\DAV\Exception\Forbidden('Card belongs to an archived or deleted friend');
        }

        // Global like the friend check above: a friend with a collective's
        // UUID would have the same card URI as its group card. SabreDAV lands
        // here for a deleted collective because getCard does not find it.
        $stmt = $this->pdo->prepare('SELECT 1 FROM collectives.collectives WHERE external_id = :external_id');
        $stmt->execute(['external_id' => $externalId]);
        if ($stmt->fetch() !== false) {
            throw new \Sabre\DAV\Exception\Forbidden(self::READ_ONLY_GROUP_CARD);
        }

        $friendData = $this->mapper->vcardToFriend($cardData, $externalId);
        $vcardJson = $this->mapper->vcardToJson($cardData);

        $this->pdo->beginTransaction();

        try {
            // Insert main friend (Epic 4: includes is_favorite)
            $stmt = $this->pdo->prepare('
                INSERT INTO friends.friends (
                    user_id, external_id, display_name, name_prefix, name_first,
                    name_middle, name_last, name_suffix, nickname, photo_url,
                    interests, vcard_raw_json, is_favorite,
                    is_deceased, deceased_date, deceased_date_precision
                ) VALUES (
                    :user_id, :external_id, :display_name, :name_prefix, :name_first,
                    :name_middle, :name_last, :name_suffix, :nickname, :photo_url,
                    :interests, :vcard_raw_json, :is_favorite,
                    :is_deceased, :deceased_date, :deceased_date_precision
                )
                RETURNING id, updated_at
            ');
            $stmt->execute([
                'user_id' => $addressBookId,
                'external_id' => $externalId,
                'display_name' => $friendData['display_name'],
                'name_prefix' => $friendData['name_prefix'] ?? null,
                'name_first' => $friendData['name_first'] ?? null,
                'name_middle' => $friendData['name_middle'] ?? null,
                'name_last' => $friendData['name_last'] ?? null,
                'name_suffix' => $friendData['name_suffix'] ?? null,
                'nickname' => $friendData['nickname'] ?? null,
                'photo_url' => $friendData['photo_url'] ?? null,
                'interests' => $friendData['interests'] ?? null,
                'vcard_raw_json' => json_encode($vcardJson, JSON_THROW_ON_ERROR),
                'is_favorite' => self::pgBool(!empty($friendData['is_favorite'])),
                'is_deceased' => self::pgBool($friendData['is_deceased'] === true),
                'deceased_date' => $friendData['deceased_date'] ?? null,
                'deceased_date_precision' => $friendData['deceased_date_precision'] ?? null,
            ]);
            $result = $stmt->fetch();
            $friendId = (int) $result['id'];

            // Insert sub-resources
            $this->insertPhones($friendId, $friendData['phones'] ?? []);
            $this->insertEmails($friendId, $friendData['emails'] ?? []);
            $this->insertAddresses($friendId, $friendData['addresses'] ?? []);
            $this->insertUrls($friendId, $friendData['urls'] ?? []);
            $this->insertDates($friendId, $friendData['dates'] ?? []);
            $this->insertSocialProfiles($friendId, $friendData['social_profiles'] ?? []);
            $this->insertProfessionalHistory($friendId, $friendData['professional_history'] ?? []);
            if (!empty($friendData['met_info'])) {
                $this->insertMetInfo($friendId, $friendData['met_info']);
            }

            // Epic 4: Assign circles from CATEGORIES
            $this->insertCircles((int) $addressBookId, $friendId, $friendData['categories'] ?? []);

            $this->pdo->commit();

            return '"' . md5($externalId . $result['updated_at']) . '"';
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Updates an existing card.
     *
     * @param mixed $addressBookId The address book ID (user_id)
     * @param string $cardUri The card URI
     * @param string $cardData vCard data
     * @return string|null New ETag
     */
    public function updateCard($addressBookId, $cardUri, $cardData): ?string
    {
        $externalId = str_replace('.vcf', '', $cardUri);
        if (!self::isUuid($externalId)) {
            return null;
        }

        $friendData = $this->mapper->vcardToFriend($cardData, $externalId);
        $vcardJson = $this->mapper->vcardToJson($cardData);

        // Get existing friend ID (before transaction - read only)
        // Same predicate as getCards/getCard: an archived friend is not part of
        // the collection, so a PUT to it must miss rather than silently edit a
        // card the client cannot read back.
        $stmt = $this->pdo->prepare('
            SELECT id, photo_url, is_deceased, deceased_date, deceased_date_precision FROM friends.friends
            WHERE user_id = :user_id
              AND external_id = :external_id
              AND deleted_at IS NULL
              AND archived_at IS NULL
        ');
        $stmt->execute(['user_id' => $addressBookId, 'external_id' => $externalId]);
        $existing = $stmt->fetch();

        if (!$existing) {
            if ($this->isVisibleCollective((int) $addressBookId, $externalId)) {
                throw new \Sabre\DAV\Exception\Forbidden(self::READ_ONLY_GROUP_CARD);
            }

            return null;
        }

        $friendId = (int) $existing['id'];

        // The mapper leaves is_deceased null when the card carries neither
        // X-FREUNDEBUCH-DECEASED nor DEATHDATE. A client that drops unknown
        // X- properties would otherwise clear "deceased, date unknown" on every
        // save, so the stored state stays, as photo_url does below.
        $keepDeceased = $friendData['is_deceased'] === null;
        $isDeceased = $keepDeceased ? $existing['is_deceased'] === true : $friendData['is_deceased'] === true;
        $deceasedDate = $keepDeceased ? $existing['deceased_date'] : $friendData['deceased_date'];
        $deceasedDatePrecision = $keepDeceased ? $existing['deceased_date_precision'] : $friendData['deceased_date_precision'];

        $this->pdo->beginTransaction();

        try {
            // Update main friend (Epic 4: includes is_favorite)
            $stmt = $this->pdo->prepare('
                UPDATE friends.friends SET
                    display_name = :display_name,
                    name_prefix = :name_prefix,
                    name_first = :name_first,
                    name_middle = :name_middle,
                    name_last = :name_last,
                    name_suffix = :name_suffix,
                    nickname = :nickname,
                    photo_url = :photo_url,
                    interests = :interests,
                    vcard_raw_json = :vcard_raw_json,
                    is_favorite = :is_favorite,
                    is_deceased = :is_deceased,
                    deceased_date = :deceased_date,
                    deceased_date_precision = :deceased_date_precision
                WHERE id = :id
                RETURNING updated_at
            ');
            $stmt->execute([
                'id' => $friendId,
                'display_name' => $friendData['display_name'],
                'name_prefix' => $friendData['name_prefix'] ?? null,
                'name_first' => $friendData['name_first'] ?? null,
                'name_middle' => $friendData['name_middle'] ?? null,
                'name_last' => $friendData['name_last'] ?? null,
                'name_suffix' => $friendData['name_suffix'] ?? null,
                'nickname' => $friendData['nickname'] ?? null,
                // The mapper only sets photo_url for an http(s) PHOTO value;
                // an inline base64 payload (what Apple clients echo back) and a
                // missing PHOTO both leave the key unset. Falling back to the
                // stored value keeps a photo the user uploaded in the app from
                // being wiped by a round-trip sync that cannot represent it.
                'photo_url' => $friendData['photo_url'] ?? $existing['photo_url'],
                'interests' => $friendData['interests'] ?? null,
                'vcard_raw_json' => json_encode($vcardJson, JSON_THROW_ON_ERROR),
                'is_favorite' => self::pgBool(!empty($friendData['is_favorite'])),
                'is_deceased' => self::pgBool($isDeceased),
                'deceased_date' => $deceasedDate,
                'deceased_date_precision' => $deceasedDatePrecision,
            ]);
            $result = $stmt->fetch();

            // Replace sub-resources (delete and re-insert)
            $this->deleteSubResources($friendId);
            $this->insertPhones($friendId, $friendData['phones'] ?? []);
            $this->insertEmails($friendId, $friendData['emails'] ?? []);
            $this->insertAddresses($friendId, $friendData['addresses'] ?? []);
            $this->insertUrls($friendId, $friendData['urls'] ?? []);
            $this->insertDates($friendId, $friendData['dates'] ?? []);
            $this->insertSocialProfiles($friendId, $friendData['social_profiles'] ?? []);
            $this->syncPrimaryProfessionalHistory($friendId, $friendData['professional_history'][0] ?? null);
            if (!empty($friendData['met_info'])) {
                $this->insertMetInfo($friendId, $friendData['met_info']);
            }

            // Epic 4: Reassign circles from CATEGORIES
            $this->insertCircles((int) $addressBookId, $friendId, $friendData['categories'] ?? []);

            $this->pdo->commit();

            return '"' . md5($externalId . $result['updated_at']) . '"';
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Deletes a card.
     *
     * @param mixed $addressBookId The address book ID (user_id)
     * @param string $cardUri The card URI
     * @return bool Success
     */
    public function deleteCard($addressBookId, $cardUri): bool
    {
        $externalId = str_replace('.vcf', '', $cardUri);
        if (!self::isUuid($externalId)) {
            return false;
        }

        // Soft delete
        $stmt = $this->pdo->prepare('
            UPDATE friends.friends
            SET deleted_at = NOW()
            WHERE user_id = :user_id
              AND external_id = :external_id
              AND deleted_at IS NULL
              AND archived_at IS NULL
        ');
        $stmt->execute([
            'user_id' => $addressBookId,
            'external_id' => $externalId,
        ]);

        if ($stmt->rowCount() > 0) {
            return true;
        }

        if ($this->isVisibleCollective((int) $addressBookId, $externalId)) {
            throw new \Sabre\DAV\Exception\Forbidden(self::READ_ONLY_GROUP_CARD);
        }

        return false;
    }

    /**
     * Returns changes since a sync token (RFC 6578).
     *
     * Returns null when the token is unknown or expired, which SabreDAV turns
     * into a full resync. That is not optional: the retention sweep deletes
     * tombstones, so answering a token from before the sweep with the rows
     * that happen to be left would silently drop deletions and leave the
     * client showing friends that no longer exist.
     *
     * @param mixed $addressBookId The address book ID
     * @param string $syncToken Previous sync token (or empty for full sync)
     * @param int $syncLevel Sync level (1 = immediate children)
     * @param int|null $limit Maximum number of results
     * @return array|null Changes with new sync token, or null to force a full resync
     */
    public function getChangesForAddressBook($addressBookId, $syncToken, $syncLevel, $limit = null): ?array
    {
        // An initial sync must report every current member, per the
        // SyncSupport contract. Deriving it from the change log instead would
        // hand a fresh client an empty address book whenever the log has been
        // pruned - the log records history, not the present state.
        if (!$syncToken) {
            // Token before card list: a friend created between the two reads
            // is then merely reported twice (a duplicate `added` on the next
            // incremental sync is harmless) instead of being missing from
            // this sync and from every later one.
            $currentSyncToken = $this->getSyncToken((int) $addressBookId);
            $uris = [];
            foreach ($this->getCards($addressBookId) as $card) {
                $uris[] = $card['uri'];
            }

            return [
                'syncToken' => $currentSyncToken,
                'added' => $uris,
                'modified' => [],
                'deleted' => [],
            ];
        }

        if (!preg_match('/^sync-(\d+)$/', $syncToken, $matches)) {
            // Not a token this backend ever issued.
            return null;
        }
        $lastChangeId = (int) $matches[1];

        // Everything the client is missing may already have been pruned.
        // sync-0 is an issued token too (a client that synced a fresh, empty
        // account); with a watermark of 0 the comparison is false and nothing
        // changes for accounts that were never pruned.
        if ($lastChangeId < $this->getPrunedThroughId((int) $addressBookId)) {
            return null;
        }
        $sql = '
            SELECT id, friend_external_id, change_type
            FROM friends.friend_changes
            WHERE user_id = :user_id
              AND id > :last_change_id
            ORDER BY id ASC
        ';
        if ($limit) {
            $sql .= ' LIMIT ' . (int) $limit;
        }

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([
            'user_id' => $addressBookId,
            'last_change_id' => $lastChangeId,
        ]);

        $added = [];
        $modified = [];
        $deleted = [];
        $maxId = $lastChangeId;

        while ($row = $stmt->fetch()) {
            $uri = $row['friend_external_id'] . '.vcf';
            $maxId = max($maxId, (int) $row['id']);

            switch ($row['change_type']) {
                case 'create':
                    // Remove from modified/deleted if present
                    $modified = array_diff($modified, [$uri]);
                    $deleted = array_diff($deleted, [$uri]);
                    if (!in_array($uri, $added, true)) {
                        $added[] = $uri;
                    }
                    break;

                case 'update':
                    if (!in_array($uri, $added, true) && !in_array($uri, $modified, true)) {
                        $modified[] = $uri;
                    }
                    break;

                case 'delete':
                    // Remove from added/modified
                    $added = array_diff($added, [$uri]);
                    $modified = array_diff($modified, [$uri]);
                    if (!in_array($uri, $deleted, true)) {
                        $deleted[] = $uri;
                    }
                    break;
            }
        }

        // The change log does not know about archiving, but getCards/getCard do:
        // an archived friend or a deleted collective that shows up as added or
        // modified would be a card the client then cannot fetch. Report it as a
        // deletion instead, which is what the client has to do with it anyway.
        $visible = $this->filterVisibleUris($addressBookId, array_merge($added, $modified));
        foreach (array_merge($added, $modified) as $uri) {
            if (!in_array($uri, $visible, true) && !in_array($uri, $deleted, true)) {
                $deleted[] = $uri;
            }
        }
        $added = array_values(array_intersect($added, $visible));
        $modified = array_values(array_intersect($modified, $visible));

        // Floored at the prune watermark: with the log swept empty there is no
        // row to raise $maxId above the client's own token, and handing back a
        // lower one than was issued reads as "never synced".
        $maxId = max($maxId, $this->getPrunedThroughId((int) $addressBookId));

        return [
            'syncToken' => 'sync-' . $maxId,
            'added' => array_values($added),
            'modified' => array_values($modified),
            'deleted' => array_values($deleted),
        ];
    }

    // Helper methods

    /**
     * The highest change id the retention sweep has removed for this user, or
     * 0 if nothing has been pruned yet.
     */
    private function getPrunedThroughId(int $userId): int
    {
        $stmt = $this->pdo->prepare('
            SELECT pruned_through_id
            FROM friends.friend_changes_pruned
            WHERE user_id = :user_id
        ');
        $stmt->execute(['user_id' => $userId]);
        $row = $stmt->fetch();

        return $row === false ? 0 : (int) $row['pruned_through_id'];
    }

    /**
     * The token advertised to clients.
     *
     * Floored at the prune watermark so it cannot go backwards: once the sweep
     * removes a user's last log row, `MAX(id)` is null and the naive token
     * would fall back to `sync-0`, which every client reads as "never synced".
     */
    private function getSyncToken(int $userId): string
    {
        // The id is bound once and joined in: PDO's pgsql driver uses native
        // prepares, where repeating a named placeholder is an error.
        $stmt = $this->pdo->prepare('
            SELECT GREATEST(
                     COALESCE((SELECT MAX(id) FROM friends.friend_changes WHERE user_id = u.id), 0),
                     COALESCE((SELECT pruned_through_id FROM friends.friend_changes_pruned WHERE user_id = u.id), 0)
                   ) AS max_id
            FROM (SELECT CAST(:user_id AS integer) AS id) u
        ');
        $stmt->execute(['user_id' => $userId]);
        $row = $stmt->fetch();

        return 'sync-' . ($row['max_id'] ?? 0);
    }

    /**
     * PDO's pgsql driver binds PHP `false` as an empty string, which Postgres
     * rejects for a boolean column. Bind the literal instead.
     */
    private static function pgBool(bool $value): string
    {
        return $value ? 'true' : 'false';
    }

    /**
     * Card URIs come straight from the client, but `external_id` is a uuid
     * column: comparing a non-UUID string raises 22P02 (a 500) instead of
     * missing cleanly.
     */
    private static function isUuid(string $value): bool
    {
        return preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $value) === 1;
    }

    /**
     * Of the given `<external_id>.vcf` URIs, the ones that are actually part of
     * the address book: not deleted, not archived friends and not deleted
     * collectives.
     *
     * @param array<string> $uris
     * @return array<string>
     */
    private function filterVisibleUris(int $addressBookId, array $uris): array
    {
        if ($uris === []) {
            return [];
        }

        $externalIds = [];
        foreach ($uris as $uri) {
            $externalId = str_replace('.vcf', '', $uri);
            if (self::isUuid($externalId)) {
                $externalIds[] = $externalId;
            }
        }
        if ($externalIds === []) {
            return [];
        }

        $placeholders = implode(',', array_fill(0, count($externalIds), '?'));
        $stmt = $this->pdo->prepare(
            'SELECT external_id FROM friends.friends
               WHERE user_id = ?
                 AND external_id::text IN (' . $placeholders . ')
                 AND deleted_at IS NULL
                 AND archived_at IS NULL
             UNION ALL
             SELECT external_id FROM collectives.collectives
               WHERE user_id = ?
                 AND external_id::text IN (' . $placeholders . ')
                 AND deleted_at IS NULL'
        );
        $stmt->execute([$addressBookId, ...$externalIds, $addressBookId, ...$externalIds]);

        $visible = [];
        while ($row = $stmt->fetch()) {
            $visible[] = $row['external_id'] . '.vcf';
        }

        return $visible;
    }

    /**
     * The user's non-deleted collectives in the input format of
     * `Mapper::collectiveToVCard`, optionally narrowed to one external id.
     *
     * `rev` is the later of `updated_at` and the newest group card change in the
     * sync log, so membership and member visibility changes move it too.
     * Members are sorted by external id to keep `MEMBER` order and ETag stable.
     *
     * @return list<array{external_id: string, name: string, rev: string, members: list<array{external_id: string, is_active: bool, archived_at: ?string, deleted_at: ?string}>}>
     */
    private function fetchCollectives(int $userId, ?string $externalId = null): array
    {
        $sql = "
            SELECT c.external_id,
                   c.name,
                   GREATEST(
                     c.updated_at,
                     (SELECT MAX(fc.changed_at)
                        FROM friends.friend_changes fc
                       WHERE fc.user_id = c.user_id
                         AND fc.friend_external_id = c.external_id)
                   ) AS rev,
                   COALESCE(
                     (SELECT json_agg(json_build_object(
                               'external_id', f.external_id,
                               'is_active', m.is_active,
                               'archived_at', f.archived_at,
                               'deleted_at', f.deleted_at)
                             ORDER BY f.external_id, m.id)
                        FROM collectives.collective_memberships m
                        JOIN friends.friends f ON f.id = m.friend_id
                       WHERE m.collective_id = c.id
                         AND f.user_id = c.user_id),
                     '[]'::json
                   ) AS members
            FROM collectives.collectives c
            WHERE c.user_id = :user_id
              AND c.deleted_at IS NULL
        ";
        $params = ['user_id' => $userId];
        if ($externalId !== null) {
            $sql .= ' AND c.external_id = :external_id';
            $params['external_id'] = $externalId;
        }
        $sql .= ' ORDER BY c.external_id';

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        $collectives = [];
        while ($row = $stmt->fetch()) {
            $collectives[] = [
                'external_id' => $row['external_id'],
                'name' => $row['name'],
                'rev' => $row['rev'],
                'members' => json_decode($row['members'], true, 512, JSON_THROW_ON_ERROR),
            ];
        }

        return $collectives;
    }

    /**
     * Card array for a collective group card. The ETag hashes the card content
     * rather than `external_id . rev` like friend cards: once the sync log is
     * pruned, `rev` falls back to `updated_at` and could repeat an older value
     * with different members; a content hash cannot.
     *
     * @param array{external_id: string, name: string, rev: string, members: list<array{external_id: string, is_active: bool, archived_at: ?string, deleted_at: ?string}>} $collective
     */
    private function groupCard(array $collective, string $cardUri): array
    {
        $carddata = $this->mapper->collectiveToVCard($collective);

        return [
            'id' => $collective['external_id'],
            'uri' => $cardUri,
            'carddata' => $carddata,
            'lastmodified' => strtotime($collective['rev']),
            'etag' => '"' . md5($carddata) . '"',
            'size' => strlen($carddata),
        ];
    }

    /**
     * True when the external id names one of the user's non-deleted
     * collectives, i.e. a group card in the address book.
     */
    private function isVisibleCollective(int $userId, string $externalId): bool
    {
        $stmt = $this->pdo->prepare('
            SELECT 1 FROM collectives.collectives
            WHERE user_id = :user_id
              AND external_id = :external_id
              AND deleted_at IS NULL
        ');
        $stmt->execute(['user_id' => $userId, 'external_id' => $externalId]);

        return $stmt->fetch() !== false;
    }

    private function deleteSubResources(int $friendId): void
    {
        // Use explicit DELETE queries for each table to avoid string concatenation
        $this->pdo->prepare('DELETE FROM friends.friend_phones WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        $this->pdo->prepare('DELETE FROM friends.friend_emails WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        $this->pdo->prepare('DELETE FROM friends.friend_addresses WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        $this->pdo->prepare('DELETE FROM friends.friend_urls WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        $this->pdo->prepare('DELETE FROM friends.friend_dates WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        $this->pdo->prepare('DELETE FROM friends.friend_social_profiles WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        $this->pdo->prepare('DELETE FROM friends.friend_met_info WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        // Epic 4: Remove circle assignments (they will be re-assigned)
        $this->pdo->prepare('DELETE FROM friends.friend_circles WHERE friend_id = :id')
            ->execute(['id' => $friendId]);
        // friends.friend_professional_history is deliberately absent: a vCard
        // cannot represent a history, so a PUT must reconcile the primary row
        // (syncPrimaryProfessionalHistory) rather than replace the table.
    }

    private function insertPhones(int $friendId, array $phones): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_phones (friend_id, phone_number, phone_type, is_primary)
            VALUES (:friend_id, :phone_number, :phone_type, :is_primary)
        ');
        foreach ($phones as $phone) {
            $stmt->execute([
                'friend_id' => $friendId,
                'phone_number' => $phone['phone_number'],
                'phone_type' => $phone['phone_type'] ?? 'mobile',
                'is_primary' => self::pgBool(!empty($phone['is_primary'])),
            ]);
        }
    }

    private function insertEmails(int $friendId, array $emails): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_emails (friend_id, email_address, email_type, is_primary)
            VALUES (:friend_id, :email_address, :email_type, :is_primary)
        ');
        foreach ($emails as $email) {
            $stmt->execute([
                'friend_id' => $friendId,
                'email_address' => $email['email_address'],
                'email_type' => $email['email_type'] ?? 'personal',
                'is_primary' => self::pgBool(!empty($email['is_primary'])),
            ]);
        }
    }

    private function insertAddresses(int $friendId, array $addresses): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_addresses (
                friend_id, street_line1, city, state_province,
                postal_code, country, address_type, is_primary
            ) VALUES (
                :friend_id, :street_line1, :city, :state_province,
                :postal_code, :country, :address_type, :is_primary
            )
        ');
        foreach ($addresses as $addr) {
            $stmt->execute([
                'friend_id' => $friendId,
                'street_line1' => $addr['street_line1'] ?? null,
                'city' => $addr['city'] ?? null,
                'state_province' => $addr['state_province'] ?? null,
                'postal_code' => $addr['postal_code'] ?? null,
                'country' => $addr['country'] ?? null,
                'address_type' => $addr['address_type'] ?? 'home',
                'is_primary' => self::pgBool(!empty($addr['is_primary'])),
            ]);
        }
    }

    private function insertUrls(int $friendId, array $urls): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_urls (friend_id, url, url_type)
            VALUES (:friend_id, :url, :url_type)
        ');
        foreach ($urls as $url) {
            $stmt->execute([
                'friend_id' => $friendId,
                'url' => $url['url'],
                'url_type' => $url['url_type'] ?? 'other',
            ]);
        }
    }

    private function insertDates(int $friendId, array $dates): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_dates (friend_id, date_value, is_year_known, date_type)
            VALUES (:friend_id, :date_value, :year_known, :date_type)
        ');
        foreach ($dates as $date) {
            $stmt->execute([
                'friend_id' => $friendId,
                'date_value' => $date['date_value'],
                'year_known' => self::pgBool(!empty($date['year_known'])),
                'date_type' => $date['date_type'],
            ]);
        }
    }

    private function insertSocialProfiles(int $friendId, array $profiles): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_social_profiles (friend_id, platform, profile_url)
            VALUES (:friend_id, :platform, :profile_url)
        ');
        foreach ($profiles as $profile) {
            $stmt->execute([
                'friend_id' => $friendId,
                'platform' => $profile['platform'] ?? 'other',
                'profile_url' => $profile['profile_url'] ?? null,
            ]);
        }
    }

    private function insertMetInfo(int $friendId, array $metInfo): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_met_info (friend_id, met_date, met_location, met_context)
            VALUES (:friend_id, :met_date, :met_location, :met_context)
        ');
        $stmt->execute([
            'friend_id' => $friendId,
            'met_date' => $metInfo['met_date'] ?? null,
            'met_location' => $metInfo['met_location'] ?? null,
            'met_context' => $metInfo['met_context'] ?? null,
        ]);
    }

    /**
     * Professional data lives in its own table since the professional-history
     * migration; `friends.friends` no longer has job_title/organization/
     * department/work_notes columns.
     */
    private function insertProfessionalHistory(int $friendId, array $entries): void
    {
        $stmt = $this->pdo->prepare('
            INSERT INTO friends.friend_professional_history (
                friend_id, job_title, organization, department, notes,
                from_month, from_year, to_month, to_year, is_primary
            ) VALUES (
                :friend_id, :job_title, :organization, :department, :notes,
                :from_month, :from_year, :to_month, :to_year, :is_primary
            )
        ');
        foreach ($entries as $entry) {
            $stmt->execute([
                'friend_id' => $friendId,
                'job_title' => $entry['job_title'] ?? null,
                'organization' => $entry['organization'] ?? null,
                'department' => $entry['department'] ?? null,
                'notes' => $entry['notes'] ?? null,
                'from_month' => $entry['from_month'] ?? null,
                'from_year' => $entry['from_year'] ?? null,
                'to_month' => $entry['to_month'] ?? null,
                'to_year' => $entry['to_year'] ?? null,
                'is_primary' => self::pgBool(!empty($entry['is_primary'])),
            ]);
        }
    }

    /**
     * Reconciles the primary professional-history entry with the single entry
     * a vCard can carry, without ever deleting rows.
     *
     * A vCard has one ORG/TITLE/ROLE slot, so absence of professional data
     * means "not representable by this client", not "the friend never had a
     * job" - and most clients re-PUT the whole card for any trivial edit.
     * Replacing the table would destroy every past position and re-date the
     * current one to today.
     *
     * @param array|null $entry The entry synthesised by Mapper::vcardToFriend
     */
    private function syncPrimaryProfessionalHistory(int $friendId, ?array $entry): void
    {
        if ($entry === null) {
            return;
        }

        $stmt = $this->pdo->prepare('
            SELECT id FROM friends.friend_professional_history
            WHERE friend_id = :friend_id AND is_primary = true
            LIMIT 1
        ');
        $stmt->execute(['friend_id' => $friendId]);
        $primary = $stmt->fetch();

        if ($primary === false) {
            // No current position on record; the synthesised entry becomes it,
            // dated from today as the Mapper already assumes.
            $this->insertProfessionalHistory($friendId, [$entry]);

            return;
        }

        // Only vCard-representable fields are touched; from_*/to_* keep the
        // dates the user entered in the app.
        $update = $this->pdo->prepare('
            UPDATE friends.friend_professional_history SET
                job_title = :job_title,
                organization = :organization,
                department = :department,
                notes = :notes
            WHERE id = :id
        ');
        $update->execute([
            'id' => (int) $primary['id'],
            'job_title' => $entry['job_title'] ?? null,
            'organization' => $entry['organization'] ?? null,
            'department' => $entry['department'] ?? null,
            'notes' => $entry['notes'] ?? null,
        ]);
    }

    /**
     * Epic 4: Assigns circles to a friend based on CATEGORIES from vCard.
     *
     * For each category name, finds an existing circle or creates a new one,
     * then links the friend to that circle.
     *
     * Uses two-step matching: exact match first, then case-insensitive fallback.
     * This preserves circle name casing while being flexible for imports.
     *
     * @param int $userId The user ID (address book owner)
     * @param int $friendId The friend's internal ID
     * @param array $categories Circle names from vCard CATEGORIES
     */
    private function insertCircles(int $userId, int $friendId, array $categories): void
    {
        if (empty($categories)) {
            return;
        }

        // Prepare statements for reuse
        // Step 1: Try exact match first (preserves casing)
        $findCircleExact = $this->pdo->prepare('
            SELECT id FROM friends.circles
            WHERE user_id = :user_id AND name = :name
        ');

        // Step 2: Fall back to case-insensitive if no exact match
        $findCircleCaseInsensitive = $this->pdo->prepare('
            SELECT id FROM friends.circles
            WHERE user_id = :user_id AND LOWER(name) = LOWER(:name)
        ');

        $createCircle = $this->pdo->prepare('
            INSERT INTO friends.circles (user_id, external_id, name, sort_order)
            VALUES (:user_id, :external_id, :name, :sort_order)
            RETURNING id
        ');

        $linkCircle = $this->pdo->prepare('
            INSERT INTO friends.friend_circles (friend_id, circle_id)
            VALUES (:friend_id, :circle_id)
            ON CONFLICT (friend_id, circle_id) DO NOTHING
        ');

        // Get current max sort_order for new circles
        $maxSort = $this->pdo->prepare('
            SELECT COALESCE(MAX(sort_order), 0) as max_sort
            FROM friends.circles WHERE user_id = :user_id
        ');
        $maxSort->execute(['user_id' => $userId]);
        $sortOrder = (int) $maxSort->fetch()['max_sort'];

        foreach ($categories as $categoryName) {
            // Trim and truncate to 100 chars to match database constraint
            $categoryName = mb_substr(trim($categoryName), 0, 100);
            if (empty($categoryName)) {
                continue;
            }

            // Step 1: Try exact match first (preserves original casing)
            $findCircleExact->execute(['user_id' => $userId, 'name' => $categoryName]);
            $circle = $findCircleExact->fetch();

            // Step 2: Fall back to case-insensitive if no exact match
            if (!$circle) {
                $findCircleCaseInsensitive->execute(['user_id' => $userId, 'name' => $categoryName]);
                $circle = $findCircleCaseInsensitive->fetch();
            }

            if ($circle) {
                $circleId = (int) $circle['id'];
            } else {
                // Create new circle
                $sortOrder++;
                $externalId = $this->generateUuid();
                $createCircle->execute([
                    'user_id' => $userId,
                    'external_id' => $externalId,
                    'name' => $categoryName,
                    'sort_order' => $sortOrder,
                ]);
                $circleId = (int) $createCircle->fetch()['id'];
            }

            // Link friend to circle
            $linkCircle->execute([
                'friend_id' => $friendId,
                'circle_id' => $circleId,
            ]);
        }
    }

    /**
     * Generates a UUID v4 for new circles created via CardDAV import.
     */
    private function generateUuid(): string
    {
        $data = random_bytes(16);
        $data[6] = chr((ord($data[6]) & 0x0f) | 0x40); // Version 4
        $data[8] = chr((ord($data[8]) & 0x3f) | 0x80); // Variant
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
    }
}
