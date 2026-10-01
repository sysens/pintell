'use client';

import dynamic from 'next/dynamic';

/**
 * The floating chat's launcher, as its own chunk: the root layout ships only
 * this wrapper, and the code loads for the members it is rendered for.
 */
export const ChatWidgetLazy = dynamic(() => import('./chat-widget'), { ssr: false });
