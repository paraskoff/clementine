/**
 * @typedef {Object} Plot
 * @property {number} x - The X coordinate in pixels
 * @property {number} y - The Y coordinate in pixels
 * @property {number} width
 * @property {number} height
 */

/**
 * @typedef {Object} Margin
 * @property {number} left
 * @property {number} right
 * @property {number} top
 * @property {number} bottom
 */

/**
 * @typedef {Object} Tick
 * @property {number} value - The domain value
 * @property {number} [position] - The pixel coordinate along the axis; undefined until the scale has a pixel range
 * @property {string} label - The formatted text to display
 */

/**
 * @typedef {Object} AxisGeometry
 * @property {string} along - Which coordinate the scale controls. {AxisOrientation.X} means tick positions are x values
 * @property {function} edge - The fixed value of the other coordinate: where the axis line sits
 * @property {number} dir - Sign of "outward" on that other coordinate. Down is +1 in SVG (y grows downward), left is -1 (x grows rightward)
 * @property {function} across - Plot size perpendicular to the axis. Only the grid needs it
 * @property {boolean} rotateTitle - Vertical axes rotate the title by -90 degrees
 */

/**
 * @typedef {Object} SvgNode
 * @property {string} tag Validated element name.
 * @property {Object<string, string>} attrs Validated attributes with string values.
 * @property {Array<SvgNode|string>} children Normalized child nodes and text.
 */

/**
 * @typedef {Object} Layout
 * @property {{width: number, height: number}} size - The whole viewBox
 * @property {Margin} margin - Resolved: every side is a number
 * @property {Plot} plot - The rectangle inside the margins
 * @property {Object<string, Scale>} scales - Keyed by axis position, pixel ranges already set
 * @property {Object<string, Axis>} axes - Keyed by axis position, bound to the same ranged scales
 */

/**
 * A layer is a plain function: (spec, layout) => SvgNode[]. It reads geometry from the layout and decides nothing
 * about it. A layer with nothing to draw returns [] (layout.md section 3).
 *
 * @typedef {function(ChartSpec, Layout): Array<SvgNode>} Layer
 */

/**
 * @typedef {Object} RangeSpec A shaded range along an axis (a band or a zone)
 * @property {[number|string, number|string]} range - [from, to], in axis values (category names or indices on a band axis)
 * @property {string} [color] - Any CSS color
 */

/**
 * @typedef {Object} AxisOptions
 * @property {number} [min] - Linear axis: lower end of the domain (required for linear)
 * @property {number} [max] - Linear axis: upper end of the domain (required for linear)
 * @property {Array<string|number>} [labels] - Band axis: the categories
 * @property {boolean} [visible=true] - Draw the axis line, ticks and title
 * @property {boolean} [ticks=true] - Draw tick marks and labels
 * @property {number} [tickCount=5] - Number of ticks to aim for
 * @property {string} [title]
 * @property {string} [units] - Appended to the title in parentheses
 * @property {boolean} [gridlines=false]
 * @property {Array<RangeSpec>} [bands=[]]
 * @property {Array<RangeSpec>} [zones=[]]
 */

/**
 * @typedef {Object} SeriesOptions
 * @property {string} [color] - Any CSS color; a palette color by position when omitted
 * @property {number} [strokeWidth=2]
 * @property {string} [dashStyle="solid"] - "solid", "dashed" or "dotted"
 * @property {boolean} [showPoints=true]
 * @property {{x?: string, y?: string}} [axes] - Axis positions the series uses; defaults to bottom and left
 */

/**
 * @typedef {Object} LevelOptions
 * @property {boolean} [visible=true]
 * @property {string} [color="gray"]
 * @property {string} [dasharray="5 3"] - SVG dash pattern
 * @property {number} [strokeSize=1]
 * @property {boolean} [showValue=true] - Show the value on the axis edge
 */

/**
 * @typedef {Object} DataPoint
 * @property {number|string} x - A number on a linear axis, a category name or index on a band axis
 * @property {number|null} [y] - null, undefined or a non-finite value leaves a gap
 */
