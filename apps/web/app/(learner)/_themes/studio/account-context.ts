'use client';

import { createContext, useContext } from 'react';
import type { LearnerAccount } from '../types';

export const Account = createContext<LearnerAccount | null>(null);

/** What the account menu knows of the person beside their name; null when that is nothing. */
export const useAccount = (): LearnerAccount | null => useContext(Account);
