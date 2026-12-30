# Freundebuch Brand Guide

## The Name

**Freundebuch** (German: "Friendship Book")

The name comes from the German tradition of the "Freundebuch": a blank book that children in kindergarten pass around to their friends. Each friend fills out a page about themselves: their favourite colour, what they want to be when they grow up, their hobbies. By the end of kindergarten, you have a book full of memories about your childhood friends.

As adults, we don't pass around friendship books. Yet we still want to remember the important details about the people in our lives: their birthdays, their kids' names, where they work, how we met, when we last caught up. Freundebuch is the grown-up version of that childhood tradition. It's not about managing "contacts" like a salesperson. It's about meaningful connections with friends, family, colleagues, neighbours, that interesting person you met at a conference.

## Who it is for

Freundebuch is a product for people who want to keep real relationships, not manage leads: individuals, and families or households sharing one address book. They want to remember a friend's kid's name and when they last caught up, on their own time, often on a phone, without pressure. Self-hosters and privacy-conscious people are a core part of them. The job: keep meaningful connections from quietly fading. Success is that people feel it helps them stay in touch and remember what matters, with full control of their data.

## Core Values

### Relationships Over Data
Traditional contact apps store data points. Freundebuch stores relationships. Every feature we build asks: "Does this help someone maintain better connections with the people they care about?" Context and story matter more than raw fields.

### Privacy First
Your relationships are intimate and personal. Your data stays yours. Self-hostable, standards-based, no lock-in, and no telemetry unless the operator sets a Sentry DSN. Nothing in the design should suggest that data leaves your control.

### Warmth and Humanity
Technology should feel human, like talking to a friend who remembers everything. The visual design should feel like opening a well-loved book (see [design-language.md](./design-language.md)).

### Simplicity Over Features
We'd rather do a few things beautifully than many things adequately. If a feature doesn't serve the core mission of helping you stay connected, we don't build it.

## What Freundebuch Is Not

- A CRM or sales tool (no pipeline, lead or touchpoint screens)
- Cold enterprise software (dense data grids, clinical language, metric dashboards)
- A social network (feeds, follower counts, engagement-maximising patterns)
- A messaging app
- A replacement for actually talking to people
- Generic AI product design

## Terminology Guide

[`locales.test.ts`](../apps/frontend/src/lib/i18n/locales.test.ts) enforces the banned terms of the table below in the interface strings.

### Do Use

| Term | Why |
|------|-----|
| **Friend** | Even when referring to all people in the app, "friend" feels warmer than "contact" |
| **Page** | Each person has a "page" in your Freundebuch (like pages in the original books) |
| **Note** | Personal observations and memories you write down |
| **Catch up** | What you do with friends, not "interactions" or "touchpoints" |
| **Circle** | A group of friends (family circle, work circle, hiking circle) |
| **Remember** | What the app helps you do: "Freundebuch remembers so you don't forget" |
| **Stay in touch** | The goal: maintaining connections over time |
| **Reach out** | The action of contacting someone |
| **Your Freundebuch** | The entire collection of your friends and memories |

### Avoid

| Don't Use | Use Instead | Why |
|-----------|-------------|-----|
| Contact | Friend, person, someone | Too transactional |
| CRM | Freundebuch, friendship book | We're not a business tool |
| Lead, prospect | (n/a) | Sales language has no place here |
| Interaction | Catch-up, conversation, meeting | Too clinical |
| Touchpoint | (n/a) | Corporate jargon |
| Pipeline | (n/a) | Sales concept |
| Engagement | Connection, relationship | Too marketing-speak |
| User | You | We talk to people, not users |
| Database | Freundebuch, your pages | Technical term |

### Contextual Terms

| Term | Definition |
|------|------------|
| **Page** | A friend's profile: all the information about one person |
| **Circle** | A way to organise friends (replaces "group" or "category") |
| **Tag** | Free-form label for quick filtering (#hiking, #bookclub); planned |
| **Encounter** | A time you met someone; together they are the history of your relationship |
| **Reminder** | A nudge to reach out to someone |
| **Collective** | A group entity (family, company, club) that friends belong to |

## Voice

This voice is for user-facing copy.

- Warm and conversational: a helpful friend who knows their stuff.
- Say "we" and "you". Talk to a person, not a "user".
- Clear and concise; respect people's time.
- No sarcasm, no forced jokes, no jargon without explanation.

| Instead of | Write |
|------------|-------|
| "No contacts found matching your search criteria." | "Hmm, no one matches that search. Try different keywords?" |
| "Contact created successfully." | "Added to your Freundebuch!" |
| "Configure your notification preferences." | "How do you want us to remind you?" |

## Feature Naming

| Technical Concept | Freundebuch Name |
|-------------------|------------------|
| Contact list | Your Freundebuch / Friends |
| Contact profile | [Name]'s page |
| Groups/categories | Circles |
| Encounter log | Encounters |
| Contact frequency alerts | Reminders |
| Data synchronization | Sync |
| Full-text search | Search |
| Dashboard | Home |
| Settings | Settings |

## The Name Abroad

While "Freundebuch" is German, friendship books exist in many cultures. The name is distinctive, carries the concept in its meaning, works as a single word, and English speakers can pronounce it (FROYN-deh-bookh).

## Tagline Options

- "Remember the people who matter"
- "Your grown-up friendship book"
- "Stay connected with the people you care about"
- "Never forget to stay in touch"
