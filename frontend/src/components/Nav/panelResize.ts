'use client';

import { createContext, useContext } from 'react';

/**
 * Lets a menu panel animate its own height (e.g. a tag's feed list opening
 * in Organize) while the glass follows it frame by frame, instead of the
 * menu tweening to the new height on its own.
 *
 * `follow(seconds, delta)`: the panel is about to change height by about
 * `delta` px over `seconds`.
 */
export type FollowPanelResize = (seconds: number, delta: number) => void;

export const PanelResizeContext = createContext<FollowPanelResize>(() => {});

export const usePanelResize = () => useContext(PanelResizeContext);
