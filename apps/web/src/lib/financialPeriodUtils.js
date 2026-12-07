import {
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    getDate,
    differenceInDays,
    parseISO,
    isValid,
    isSameMonth,
    format,
    isWeekend,
    subDays,
} from 'date-fns';

// Helper to get the nearest previous business day without crossing into the previous month
function getPreviousBusinessDayInMonth(date) {
    let d = new Date(date);
    while (isWeekend(d) && isSameMonth(subDays(d, 1), date)) {
        d = subDays(d, 1);
    }
    return d;
}

// Helper to get the last business day of a month
function getLastBusinessDayOfMonth(date) {
    const d = endOfMonth(date);
    return getPreviousBusinessDayInMonth(d);
}

export function getFinancialsForMonth(currentMonthDate, recurringTransactions = [], transactions = []) {
    const monthStart = startOfMonth(currentMonthDate);
    const monthEnd = endOfMonth(currentMonthDate);
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

    // Pre-index realized recurring transactions in this month for O(1) lookup
    const realizedKeys = new Set();
    const monthTransactions = [];

    for (const t of transactions) {
        if (!t.date) continue;
        const tDate = parseISO(t.date);
        if (!isValid(tDate)) continue;
        if (isSameMonth(tDate, currentMonthDate)) {
            const normalized = {
                ...t,
                name: t.name || t.title,
                date: tDate,
                status: t.status === 'PAID' ? 'CONFIRMED' : (t.status || (t.isPaid ? 'CONFIRMED' : 'PROJECTED')),
            };
            monthTransactions.push(normalized);
            const recId = t.fixedItemId || t.recurringTransactionId;
            if (recId) {
                realizedKeys.add(`${recId}|${format(tDate, 'yyyy-MM-dd')}`);
            }
        }
    }

    const allItems = [...monthTransactions];

    // Process Recurring Transactions (Projections)
    for (const item of recurringTransactions) {
        if (!item.startDate) continue;
        const startDate = parseISO(item.startDate);
        if (!isValid(startDate)) continue;
        const endDate = item.endDate ? parseISO(item.endDate) : null;

        if (startDate > monthEnd) continue;

        const expectedDates = [];

        if (item.frequency === 'MONTHLY') {
            const startDay = getDate(startDate);
            const daysInCurrentMonth = getDate(monthEnd);
            const clamped = startDay > daysInCurrentMonth;
            const targetDay = clamped ? daysInCurrentMonth : startDay;

            let expectedDate = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth(), targetDay);

            // Only shift to previous business day when clamped to month-end (e.g. day 30 in Feb)
            // or when shifting stays strictly inside the current month (never drops day 1/2 into prev month)
            if (clamped) {
                expectedDate = getPreviousBusinessDayInMonth(expectedDate);
            }

            if (expectedDate >= startDate && (!endDate || expectedDate <= endDate)) {
                expectedDates.push(expectedDate);
            }
        } else if (item.frequency === 'LAST_BUSINESS_DAY_OF_MONTH') {
            const lastBiz = getLastBusinessDayOfMonth(currentMonthDate);
            if (lastBiz >= startDate && (!endDate || lastBiz <= endDate)) {
                expectedDates.push(lastBiz);
            }
        } else if (['WEEKLY', 'BIWEEKLY', 'YEARLY'].includes(item.frequency)) {
            for (const day of daysInMonth) {
                let isDue = false;
                if (item.frequency === 'WEEKLY') {
                    const diff = differenceInDays(day, startDate);
                    if (day >= startDate && diff % 7 === 0 && (!endDate || day <= endDate)) {
                        isDue = true;
                    }
                } else if (item.frequency === 'BIWEEKLY') {
                    const diff = differenceInDays(day, startDate);
                    if (day >= startDate && diff % 14 === 0 && (!endDate || day <= endDate)) {
                        isDue = true;
                    }
                } else if (item.frequency === 'YEARLY') {
                    if (
                        day >= startDate &&
                        getDate(day) === getDate(startDate) &&
                        day.getMonth() === startDate.getMonth() &&
                        (!endDate || day <= endDate)
                    ) {
                        isDue = true;
                    }
                }
                if (isDue) expectedDates.push(day);
            }
        }

        for (const date of expectedDates) {
            const dateStr = format(date, 'yyyy-MM-dd');
            if (item.skippedDates && item.skippedDates.includes(dateStr)) {
                continue;
            }
            if (realizedKeys.has(`${item.id}|${dateStr}`)) {
                continue;
            }
            allItems.push({
                id: `projection-${item.id}-${dateStr}`,
                date,
                amount: item.amount,
                name: item.title || item.name,
                categoryId: item.categoryId,
                description: item.description,
                type: item.type,
                status: 'PROJECTED',
                fixedItemId: item.id,
                recurringTransactionId: item.id,
                isVariable: item.isVariable,
                originalItem: item,
            });
        }
    }

    return allItems.sort((a, b) => a.date - b.date);
}
