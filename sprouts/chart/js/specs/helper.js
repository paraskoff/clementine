/**
 * @param {string} name 
 * @param {string} value 
 * @param {Set<string>} allowedSet 
 * @returns 
 */ 
function validateEnum(name, value, allowedSet) {
    if (value === undefined || value === null || typeof value !== "string") {
        throw new TypeError(`Parameter '${name}' is required and must be a string.`);
    }
    if (!allowedSet.has(value)) {
        throw new TypeError(
            `Invalid '${name}': "${value}". Expected one of: ${[...allowedSet].join(", ")}.`
        );
    }
    return value;
}