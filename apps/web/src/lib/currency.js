import { api } from './api';

export async function fetchExchangeRates(dateStr, currencies = []) {
    const targetCurrencies = [...new Set(currencies.filter(c => c !== 'BRL' && c))];

    if (targetCurrencies.length === 0) {
        return {};
    }

    try {
        const { rates } = await api.exchangeRates(dateStr, targetCurrencies);
        return rates || {};
    } catch (error) {
        console.error('Failed to fetch exchange rates', error);
        return {};
    }
}
