import { useState, useRef, useCallback, useEffect } from "react";

export function useToast(defaultDurationMs: number = 2000) {
    const [toastMessage, setToastMessage] = useState("");
    const [toastVisible, setToastVisible] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showToast = useCallback(
        (message: string, durationMs: number = defaultDurationMs) => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
            }
            setToastMessage(message);
            setToastVisible(true);
            timerRef.current = setTimeout(() => {
                setToastVisible(false);
                timerRef.current = null;
            }, durationMs);
        },
        [defaultDurationMs]
    );

    useEffect(() => {
        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
            }
        };
    }, []);

    return { toastMessage, toastVisible, showToast };
}
