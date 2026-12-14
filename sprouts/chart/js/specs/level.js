class LevelSpec {
    /**
     * @param {string} name 
     * @param {number} value 
     * @param {LevelOptions} [options={}]
     */
    constructor(name, value, options = {}) {
        this.options = {
            visible: true,
            color: "gray",
            dasharray: "5 3",
            strokeSize: 1,
            showValue: true
        };
        this.name = name;
        this.value = value;
        this.setOptions(options);
    }

    /**
     * @param {LevelOptions} options merged over the defaults
     */
    setOptions(options) {
        for (const key of Object.keys(options)) {
            this.options[key] = options[key];
        }
    }
}