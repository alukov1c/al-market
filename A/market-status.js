(() => {
    function getZonedTime(date, timeZone) {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone,
            weekday: "short",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
        }).formatToParts(date);

        return Object.fromEntries(
            parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value])
        );
    }

    function getMarketStatus(date) {
        const newYork = getZonedTime(date, "America/New_York");
        const utc = getZonedTime(date, "UTC");
        const newYorkMinutes = Number(newYork.hour) * 60 + Number(newYork.minute);
        const utcMinutes = Number(utc.hour) * 60 + Number(utc.minute);
        const weekdayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
        const newYorkDay = weekdayIndex[newYork.weekday];
        const utcDay = weekdayIndex[utc.weekday];
        const dateKey = `${newYork.year}-${newYork.month}-${newYork.day}`;
        const nasdaqHolidays2026 = new Set([
            "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
            "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25"
        ]);
        const nasdaqEarlyClose2026 = new Set(["2026-11-27", "2026-12-24"]);
        const isForexOpen = (newYorkDay === 0 && newYorkMinutes >= 17 * 60)
            || (newYorkDay >= 1 && newYorkDay <= 4)
            || (newYorkDay === 5 && newYorkMinutes < 17 * 60);
        const isGoldOpen = (newYorkDay === 0 && newYorkMinutes >= 18 * 60)
            || (newYorkDay >= 1 && newYorkDay <= 4
                && (newYorkMinutes < 17 * 60 || newYorkMinutes >= 18 * 60))
            || (newYorkDay === 5 && newYorkMinutes < 17 * 60);
        const isBrentOpen = (utcDay === 0 && utcMinutes >= 22 * 60)
            || (utcDay >= 1 && utcDay <= 4 && utcMinutes < 22 * 60)
            || (utcDay === 5 && utcMinutes < 22 * 60);
        const nasdaqClose = nasdaqEarlyClose2026.has(dateKey) ? 13 * 60 : 16 * 60;
        const isNasdaqOpen = newYorkDay >= 1 && newYorkDay <= 5
            && !nasdaqHolidays2026.has(dateKey)
            && newYorkMinutes >= 9 * 60 + 30
            && newYorkMinutes < nasdaqClose;

        return {
            gold: isGoldOpen,
            brent: isBrentOpen,
            crypto: true,
            forex: isForexOpen,
            nasdaq: isNasdaqOpen
        };
    }

    const forexSessions = {
        sydney: {
            label: "Sidnej",
            timeZone: "Australia/Sydney",
            openMinutes: 7 * 60,
            closeMinutes: 16 * 60
        },
        tokyo: {
            label: "Tokio",
            timeZone: "Asia/Tokyo",
            openMinutes: 9 * 60,
            closeMinutes: 18 * 60
        },
        london: {
            label: "London",
            timeZone: "Europe/London",
            openMinutes: 8 * 60,
            closeMinutes: 17 * 60
        },
        newYork: {
            label: "Njujork",
            timeZone: "America/New_York",
            openMinutes: 8 * 60,
            closeMinutes: 17 * 60
        }
    };

    function isForexSessionOpen(date, session) {
        const zonedTime = getZonedTime(date, session.timeZone);
        const weekdayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
        const day = weekdayIndex[zonedTime.weekday];
        const minutes = Number(zonedTime.hour) * 60 + Number(zonedTime.minute);

        return day >= 1 && day <= 5
            && minutes >= session.openMinutes
            && minutes < session.closeMinutes;
    }

    function getForexSessionCloseCountdown(date, session) {
        const zonedTime = getZonedTime(date, session.timeZone);
        const currentSeconds = Number(zonedTime.hour) * 3600
            + Number(zonedTime.minute) * 60
            + date.getSeconds();
        const remainingSeconds = Math.max(0, session.closeMinutes * 60 - currentSeconds);
        const hours = Math.floor(remainingSeconds / 3600);
        const minutes = Math.floor((remainingSeconds % 3600) / 60);
        const seconds = remainingSeconds % 60;

        return [hours, minutes, seconds]
            .map((value) => String(value).padStart(2, "0"))
            .join(":");
    }

    function formatForexCountdown(totalSeconds) {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        return [hours, minutes, seconds]
            .map((value) => String(value).padStart(2, "0"))
            .join(":");
    }

    function findNextForexSessionOpen(date, session) {
        const searchStep = 30 * 60 * 1000;
        let closedTime = date.getTime();
        let openTime = closedTime + searchStep;

        while (!isForexSessionOpen(new Date(openTime), session)) {
            closedTime = openTime;
            openTime += searchStep;
        }

        while (openTime - closedTime > 1000) {
            const middleTime = Math.floor((closedTime + openTime) / 2000) * 1000;

            if (isForexSessionOpen(new Date(middleTime), session)) {
                openTime = middleTime;
            } else {
                closedTime = middleTime;
            }
        }

        return openTime;
    }

    function updateMarketItems(items, status) {
        for (const item of items) {
            const isOpen = status[item.dataset.marketStatus];
            item.classList.toggle("is-open", isOpen);
            item.title = item.textContent.trim() + (isOpen ? " - aktivno" : " - zatvoreno");
        }
    }

    const sessionFormatters = new Map(
        Object.entries(forexSessions).map(([key, session]) => [key, {
            clock: new Intl.DateTimeFormat("sr-Latn-RS", {
                timeZone: session.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
            }),
            next: new Intl.DateTimeFormat("sr-Latn-RS", {
                timeZone: session.timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
            })
        }])
    );

    class AlMarketStatus extends HTMLElement {
        connectedCallback() {
            if (!this.hasChildNodes()) {
                this.innerHTML = `<div class="section-status-track">
                <div class="section-status-market-window">
                    <div class="section-status-markets">
                        <span class="market-status-item" data-market-status="gold"><span class="market-status-dot" aria-hidden="true"></span>Zlato</span>
                        <span class="market-status-item" data-market-status="brent"><span class="market-status-dot" aria-hidden="true"></span>Brent</span>
                        <span class="market-status-item" data-market-status="crypto"><span class="market-status-dot" aria-hidden="true"></span>Kripto</span>
                        <span class="market-status-item" data-market-status="forex"><span class="market-status-dot" aria-hidden="true"></span>Forex</span>
                        <span class="market-status-item" data-market-status="nasdaq"><span class="market-status-dot" aria-hidden="true"></span>Nasdaq</span>
                        <strong>FX sesije</strong>
                    </div>
                </div>
                <div class="section-status-session-window">
                    <div class="section-status-sessions">
                        <span class="market-status-item" data-summary-session="sydney"><span class="market-status-dot" aria-hidden="true"></span>Sidnej <span class="session-strip-times"><span class="session-local-time"></span><span class="session-transition-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4H5v16h7m-3-8h11m-4-4 4 4-4 4"/></svg></span><span class="session-transition-time"></span></span></span>
                        <span class="market-status-item" data-summary-session="tokyo"><span class="market-status-dot" aria-hidden="true"></span>Tokio <span class="session-strip-times"><span class="session-local-time"></span><span class="session-transition-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4H5v16h7m-3-8h11m-4-4 4 4-4 4"/></svg></span><span class="session-transition-time"></span></span></span>
                        <span class="market-status-item" data-summary-session="london"><span class="market-status-dot" aria-hidden="true"></span>London <span class="session-strip-times"><span class="session-local-time"></span><span class="session-transition-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4H5v16h7m-3-8h11m-4-4 4 4-4 4"/></svg></span><span class="session-transition-time"></span></span></span>
                        <span class="market-status-item" data-summary-session="newYork"><span class="market-status-dot" aria-hidden="true"></span>Njujork <span class="session-strip-times"><span class="session-local-time"></span><span class="session-transition-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4H5v16h7m-3-8h11m-4-4 4 4-4 4"/></svg></span><span class="session-transition-time"></span></span></span>
                    </div>
                </div>
            </div>`;
            }
            this.tabIndex = 0;
            this.setAttribute("aria-label", "Tržišta i FX sesije");
            const markets = this.querySelectorAll("[data-market-status]");
            const sessions = this.querySelectorAll("[data-summary-session]");
            const nextOpenTimes = new Map();

            const refresh = () => {
                if (this.closest("[hidden]") || !this.getClientRects().length) return;
                const now = new Date();
                updateMarketItems(markets, getMarketStatus(now));

                for (const item of sessions) {
                    const key = item.dataset.summarySession;
                    const session = forexSessions[key];
                    const formatters = sessionFormatters.get(key);
                    const isOpen = isForexSessionOpen(now, session);
                    const localTime = formatters.clock.format(now);
                    let transition;

                    if (isOpen) {
                        nextOpenTimes.delete(key);
                        transition = String(Math.floor(session.closeMinutes / 60)).padStart(2, "0") + ":"
                            + String(session.closeMinutes % 60).padStart(2, "0");
                    } else {
                        let nextOpen = nextOpenTimes.get(key);
                        if (!nextOpen || nextOpen <= now.getTime()) {
                            nextOpen = findNextForexSessionOpen(now, session);
                            nextOpenTimes.set(key, nextOpen);
                        }
                        transition = formatters.next.format(nextOpen);
                    }

                    item.classList.toggle("is-open", isOpen);
                    item.title = session.label + " · lokalno " + localTime + " · "
                        + (isOpen ? "zatvara se " : "otvara se ") + transition;
                    item.setAttribute("aria-label", item.title);
                    item.querySelector(".session-local-time").textContent = localTime;
                    item.querySelector(".session-transition-icon").classList.toggle("is-closing", isOpen);
                    item.querySelector(".session-transition-time").textContent = transition;
                }
            };

            refresh();
            this.statusTimer = window.setInterval(refresh, 1000);
        }

        disconnectedCallback() {
            window.clearInterval(this.statusTimer);
        }
    }

    window.alMarketStatus = {
        getZonedTime, getMarketStatus, updateMarketItems, forexSessions, isForexSessionOpen,
        getForexSessionCloseCountdown, findNextForexSessionOpen, formatForexCountdown
    };
    customElements.define("al-market-status", AlMarketStatus);
})();
