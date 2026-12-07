import { addMonths, format, isValid } from 'date-fns';

function parsePtBrNumber(raw) {
    const cleaned = String(raw || '').replace(/R\$/g, '').trim();
    if (!cleaned) return NaN;
    // If string contains comma (pt-BR decimal), strip thousand dots and convert comma to dot
    if (cleaned.includes(',')) {
        return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
    }
    return parseFloat(cleaned);
}

function parseBrDate(dateStr) {
    let [day, month, year] = String(dateStr || '').trim().split('/');
    if (!day || !month || !year) return null;
    if (year.length === 2) {
        year = `20${year}`;
    }
    const d = new Date(Number(year), Number(month) - 1, Number(day));
    return isValid(d) ? d : null;
}

export const parseC6CSV = (csvContent) => {
    const lines = csvContent.split('\n');
    const transactions = [];
    const errors = [];

    const ignorePhrases = [
        'Inclusao de Pagamento',
        'Anuidade Diferenciada',
        'Estorno Tarifa'
    ];

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const columns = line.split(';');
        if (columns.length < 9) {
            errors.push(`Linha ${i + 1}: colunas insuficientes`);
            continue;
        }

        try {
            const dateStr = columns[0].trim();
            const cardName = columns[1].trim();
            const cardLastDigits = columns[2].trim();
            const category = columns[3].trim();
            const description = columns[4].trim();
            const installmentStr = columns[5]?.trim() || 'Única';
            const amountStr = columns[8].trim();

            if (ignorePhrases.some(phrase => description.includes(phrase))) {
                continue;
            }

            let dateObj = parseBrDate(dateStr);
            if (!dateObj) {
                errors.push(`Linha ${i + 1}: data inválida (${dateStr})`);
                continue;
            }

            const amount = parsePtBrNumber(amountStr);
            if (isNaN(amount)) {
                errors.push(`Linha ${i + 1}: valor inválido (${amountStr})`);
                continue;
            }

            if (amount <= 0) {
                continue;
            }

            if (installmentStr.includes('/')) {
                const [current] = installmentStr.split('/').map(Number);
                if (!isNaN(current) && current > 1) {
                    dateObj = addMonths(dateObj, current - 1);
                }
            }

            const finalDate = format(dateObj, 'yyyy-MM-dd');

            transactions.push({
                date: finalDate,
                description,
                categoryOriginal: category,
                amount,
                type: 'EXPENSE',
                originalLine: i + 1,
                installment: installmentStr,
                cardName,
                cardLastDigits
            });
        } catch (e) {
            errors.push(`Linha ${i + 1}: erro ao processar - ${e.message}`);
        }
    }

    return { transactions, errors };
};

export const parseXpCSV = (csvContent) => {
    const lines = csvContent.split('\n');
    const transactions = [];
    const errors = [];

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const columns = line.split(';');
        if (columns.length < 4) {
            errors.push(`Linha ${i + 1}: colunas insuficientes`);
            continue;
        }

        try {
            const dateStr = columns[0].trim();
            const description = columns[1].trim();
            const cardName = columns[2].trim();
            const amountStr = columns[3].trim();
            const installmentStr = columns[4]?.trim() || '-';

            let dateObj = parseBrDate(dateStr);
            if (!dateObj) {
                errors.push(`Linha ${i + 1}: data inválida (${dateStr})`);
                continue;
            }

            const amount = parsePtBrNumber(amountStr);
            if (isNaN(amount)) {
                errors.push(`Linha ${i + 1}: valor inválido (${amountStr})`);
                continue;
            }

            if (amount <= 0) {
                continue;
            }

            let finalDescription = description.trim();

            if (installmentStr.includes(' de ')) {
                const [current, total] = installmentStr.split(' de ').map(Number);
                if (!isNaN(current) && !isNaN(total)) {
                    finalDescription += ` (${current}/${total})`;
                    if (current > 1) {
                        dateObj = addMonths(dateObj, current - 1);
                    }
                }
            }

            const finalDate = format(dateObj, 'yyyy-MM-dd');

            transactions.push({
                date: finalDate,
                description: finalDescription,
                categoryOriginal: description,
                amount,
                type: 'EXPENSE',
                originalLine: i + 1,
                installment: installmentStr,
                cardName,
            });
        } catch (e) {
            errors.push(`Linha ${i + 1}: erro ao processar - ${e.message}`);
        }
    }

    return { transactions, errors };
};

export const parseTransactionsCSV = parseC6CSV;
