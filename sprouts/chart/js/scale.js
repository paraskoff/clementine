class LinearScale {
    constructor(domain, range) {
        this.domain = domain;
        this.scale = this.#create(domain, range);
    }

    #create(domain, range) {
        const [d0, d1] = domain;
        const [r0, r1] = range;

        return value => r0 + (value - d0) * (r1 - r0) / (d1 - d0);
    }

    interpolate(value) {
        return this.scale(value);
    }
}