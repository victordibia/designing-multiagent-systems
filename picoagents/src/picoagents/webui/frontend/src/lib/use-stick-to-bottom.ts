import { useCallback, useLayoutEffect, useRef, useState } from "react";

const MARGIN_PX = 48;

/** Keeps a scrolling element at its end as `content` grows, until the reader
 *  scrolls up. Scrolling back to the end resumes it. With no content (null) the
 *  element stays at its start. */
export function useStickToBottom(content: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const isFollowing = useRef(true);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const scrollToBottom = useCallback(() => {
    isFollowing.current = true;
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  useLayoutEffect(() => {
    if (content !== null && isFollowing.current) scrollToBottom();
  }, [content, scrollToBottom]);

  const onScroll = useCallback(() => {
    const element = ref.current;
    if (!element || content === null) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    isFollowing.current = distance < MARGIN_PX;
    setIsAtBottom(isFollowing.current);
  }, [content]);

  return { ref, onScroll, isAtBottom, scrollToBottom };
}
