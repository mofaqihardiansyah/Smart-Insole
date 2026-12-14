/**
 * The outline of one insole's sole, in the map's local coordinates: 200 units
 * across, toes at the top, the medial edge on the left.
 *
 * This is a single closed contour, not a body plus five toes. Drawn as separate
 * ellipses the toes read as balloons stuck to a blob and their seams show
 * through; a union of the shapes is one silhouette, which is what a footprint
 * looks like.
 *
 * The geometry was built once, offline, by unioning the diagram's sole path with
 * the five toe ellipses and simplifying to 0.3 units, and is inlined because the
 * map is drawn in several states and must not depend on a runtime boolean-ops
 * library. The fused contour is what it was checked against; if the toes ever
 * move, regenerate it rather than nudging the points by hand.
 *
 * The sensor sites sit inside it: hallux (58, 100), mt1 (64, 144), mt3 (116,
 * 128), mt5 (160, 146), heel (100, 330).
 */
export const PLANTAR_FOOTPRINT =
  'M 79.9 63.7 L 78.6 56.9 L 76.6 52.1 L 73.8 47.9 L 70.3 44.3 L 66.3 41.6' +
  '   L 61.8 39.8 L 57.2 39.0 L 52.5 39.3 L 47.9 40.6 L 43.7 42.8 L 40.8 45.1' +
  '   L 37.4 48.9 L 34.8 53.3 L 33.0 58.2 L 32.1 63.4 L 32.1 68.6 L 33.4 75.1' +
  '   L 36.7 82.1 L 41.7 87.7 L 47.2 91.1 L 44.7 94.3 L 43.0 98.3' +
  '   L 42.1 103.1 L 41.8 109.1 L 42.6 119.8 L 43.9 129.9 L 45.8 139.5' +
  '   L 48.5 149.5 L 52.3 160.0 L 56.9 170.3 L 61.3 177.8 L 71.7 193.8' +
  '   L 76.3 202.5 L 79.9 212.5 L 81.9 224.5 L 82.2 230.1 L 81.8 236.8' +
  '   L 80.8 243.2 L 78.8 250.6 L 74.3 262.6 L 61.2 291.1 L 58.0 300.0' +
  '   L 56.1 307.4 L 54.5 317.9 L 53.9 328.6 L 54.4 339.5 L 56.1 350.1' +
  '   L 59.2 360.3 L 63.0 368.5 L 68.0 376.0 L 74.0 381.7 L 80.6 385.9' +
  '   L 88.0 388.7 L 96.5 389.9 L 106.3 389.7 L 115.2 388.4 L 123.4 385.9' +
  '   L 130.9 382.4 L 137.6 377.9 L 143.4 372.6 L 148.1 366.3 L 151.9 359.2' +
  '   L 154.1 352.8 L 155.5 345.9 L 156.0 338.6 L 155.9 299.3 L 156.2 287.7' +
  '   L 160.3 254.0 L 162.2 214.8 L 163.4 201.1 L 166.3 181.7 L 173.4 141.0' +
  '   L 174.6 127.7 L 174.3 116.6 L 178.1 114.1 L 181.1 109.4 L 182.8 103.3' +
  '   L 182.9 97.5 L 181.9 92.7 L 180.2 88.6 L 177.7 85.4 L 174.7 83.5' +
  '   L 171.5 83.0 L 168.3 84.0 L 165.4 86.3 L 163.0 90.3 L 162.0 84.0' +
  '   L 160.0 78.7 L 157.2 74.5 L 153.8 71.9 L 150.6 71.0 L 146.8 71.6' +
  '   L 143.9 73.5 L 140.9 77.0 L 139.6 69.7 L 137.1 63.9 L 133.7 59.4' +
  '   L 131.7 57.8 L 128.9 56.5 L 126.0 56.0 L 123.8 56.3 L 119.6 58.3' +
  '   L 115.9 62.2 L 112.8 68.5 L 111.0 59.7 L 109.1 55.5 L 106.8 51.9' +
  '   L 104.0 49.1 L 100.9 47.1 L 97.7 46.1 L 94.3 46.1 L 90.3 47.5' +
  '   L 85.9 51.1 L 82.3 56.5 Z';
