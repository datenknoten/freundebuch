# Key Principles

## 1. Privacy First

Your data is private and under your control.

- Self-hostable
- No telemetry or tracking without explicit consent
- GDPR compliance is a goal; self-service data export and account deletion are planned
- Stored notification channel credentials are encrypted at rest

## 2. Standards-Compliant

Use open standards, no vendor lock-in.

- vCard 4.0 for friend data
- CardDAV for device sync
- WebAuthn (passkeys) for passwordless authentication
- Planned: CalDAV calendars, iCalendar reminders, JSON and CSV export

## 3. User-Friendly

Intuitive from the start, no manual required.

- Mobile-first responsive design
- Clear navigation and information hierarchy
- Helpful error messages
- Progressive disclosure of advanced features

## 4. Flexible Deployment

Works however you want to run it, for one person or several. After the first account, registration stays closed unless `ALLOW_SIGNUP` is `true`.

## 5. Security by Default

Security is not an afterthought.

- Input validation at all API boundaries (ArkType)
- SQL injection prevention (PgTyped)
- Secure password hashing (scrypt)
- Session-based authentication via Better Auth, with passkey (WebAuthn) support
- App-specific passwords for CardDAV clients

## Design Constraints

- Support for 10,000+ friends per account
- Mobile-first responsive design (no native apps initially)
- No enterprise features, social media integration, or complex automation
- This is a personal tool, not a sales or business CRM
