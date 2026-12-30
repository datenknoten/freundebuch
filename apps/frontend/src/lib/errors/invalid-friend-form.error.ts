import { ValidationError } from '@datenknoten/kit';

/** The friend form holds a value that cannot be saved; the message is shown in the form. */
export class InvalidFriendFormError extends ValidationError {}
