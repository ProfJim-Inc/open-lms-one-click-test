'use client';

import { styled } from '@mui/material/styles';
import { Button, CopyButton } from '@open-lms/maker-ui';
import { phoneTall } from './touch';

/** A button of a page or a row that a phone draws as tall as a finger needs. */
export const TouchButton = styled(Button)(({ theme }) => phoneTall(theme));

/** The same, for the button that copies. */
export const TouchCopyButton = styled(CopyButton)(({ theme }) => phoneTall(theme));
