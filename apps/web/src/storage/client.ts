// The app's single database connection and repository.

import { createIdGenerator } from '@paperloop/core';
import { openDatabase } from './db.ts';
import { createRepository } from './repository.ts';

export const db = openDatabase();
export const ids = createIdGenerator(() => crypto.randomUUID());
export const repository = createRepository({ db, ids, now: () => new Date().toISOString() });
