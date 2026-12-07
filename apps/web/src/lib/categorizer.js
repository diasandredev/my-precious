const normalizeText = (str) =>
    String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();

/**
 * Centralized logic for transaction categorization.
 * Handles parsing description keywords and mapping original CSV categories to internal IDs.
 */
export class Categorizer {
    constructor(categories) {
        this.categories = categories || [];
    }

    /**
     * Tries to find the best matching category for a transaction.
     * @param {string} description - The transaction description.
     * @param {string} originalCategory - The category from the CSV file (optional).
     * @returns {string} The ID of the matching category, or 'cat_other' if not found.
     */
    categorize(description, originalCategory = '') {
        const desc = normalizeText(description);
        const catOriginal = normalizeText(originalCategory);

        // Specific rules first; short ambiguous tokens use word-boundary regex
        const keywordRules = [
            // --- Cuidados Pessoais (before generic BAR rule) ---
            ['BARBEARIA', 'Cuidados pessoais'],
            ['ERNANI', 'Cuidados pessoais'],

            // --- Assinaturas / Subscriptions ---
            ['GAMERS CLUB', 'Assinaturas'],
            ['NETFLIX', 'Assinaturas'],
            ['SMILES', 'Assinaturas'],
            ['APPLE', 'Assinaturas'],
            ['MELIMAIS', 'Assinaturas'],
            ['SPOTIFY', 'Assinaturas'],
            ['WELLHUB', 'Assinaturas'],
            ['HBOMAX', 'Assinaturas'],
            ['TV POR ASSINATURA', 'Assinaturas'],
            ['ENTRETENIMENTO', 'Assinaturas'],
            ['GOOGLE ONE', 'Assinaturas'],
            ['IFOOD CLUB', 'Assinaturas'],

            // --- Compras / Shopping ---
            ['AMAZON', 'Compras'],
            ['MERCADOLIVRE', 'Compras'],
            ['STEAM', 'Compras'],
            ['ALIEXPRESS', 'Compras'],
            ['DEPARTAMENTO', 'Compras'],
            ['DESCONTO', 'Compras'],
            ['SHOP', 'Compras'],

            // --- Viagem / Travel ---
            ['AIR EUROPA', 'Viagem'],
            ['LATAM', 'Viagem'],
            ['TAP', 'Viagem'],
            ['JETSMART', 'Viagem'],
            ['T&E', 'Viagem'],
            ['AIRBNB', 'Viagem'],

            // --- Restaurantes / Food ---
            ['RESTAURANTE', 'Restaurantes'],
            [/\bBAR\b/, 'Restaurantes'],
            ['PIZZA', 'Restaurantes'],
            ['PADARIA', 'Restaurantes'],
            ['CERVEJEIRA', 'Restaurantes'],
            ['LANCHONETE', 'Restaurantes'],
            ['NEMA', 'Restaurantes'],

            // --- Supermercado / Groceries ---
            ['SUPERMERCADO', 'Supermercado'],
            ['MERCEARIA', 'Supermercado'],
            ['SILVEIRA', 'Supermercado'],
            ['ANGELONI', 'Supermercado'],
            ['KRETZER', 'Supermercado'],
            ['FEIRA', 'Supermercado'],
            ['PANIFICACAO', 'Supermercado'],

            // --- Saúde e Farmácia ---
            ['FARMACIA', 'Farmacia'],
            ['DROGASIL', 'Farmacia'],
            ['PANVEL', 'Farmacia'],
            ['BIOLAB', 'Farmacia'],
            ['HEALTH', 'Farmacia'],

            // --- Yoda / Pets ---
            ['AGROVETERINARIA SC PET', 'Yoda'],

            // --- Vestuário / Clothing ---
            ['VESTUARIO', 'Vestuario'],
            ['ROUPAS', 'Vestuario'],
            ['HERING', 'Vestuario'],
            ['ZARA', 'Vestuario'],
            ['COTTON ON', 'Vestuario'],
            ['LOUNGERIE', 'Vestuario'],

            // --- Transporte / Transport ---
            ['TRANSPORTE', 'Transporte'],
            ['UBER', 'Transporte'],
            ['99POP', 'Transporte'],

            // --- Carro ---
            ['POSTO', 'Carro'],

            // --- Internet / Telecom ---
            ['TELECOMUNICA', 'Internet'],
            ['VIVO', 'Internet'],
            ['INTERNET', 'Internet']
        ];

        const matchesRule = (text, rule) => {
            if (rule instanceof RegExp) return rule.test(text);
            return text.includes(rule);
        };

        // Check Description first
        for (const [rule, categoryName] of keywordRules) {
            if (matchesRule(desc, rule)) {
                const match = this.findCategoryByName(categoryName);
                if (match) return match.id;
            }
        }

        // Check Original Category second
        for (const [rule, categoryName] of keywordRules) {
            if (matchesRule(catOriginal, rule)) {
                const match = this.findCategoryByName(categoryName);
                if (match) return match.id;
            }
        }

        return 'cat_other';
    }

    findCategoryByName(name) {
        const target = normalizeText(name);
        return this.categories.find(c => normalizeText(c.name) === target);
    }
}

export const categorizeTransaction = (description, originalCategory, categories) => {
    const categorizer = new Categorizer(categories);
    return categorizer.categorize(description, originalCategory);
};
