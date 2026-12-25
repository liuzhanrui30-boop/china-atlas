// RN Web's Animated barrel initializes its list, section list, scroll and
// image wrappers too. Use the same implementation and View as the barrel,
// only when a sheet needs its drag animation.
import {PanResponder} from 'react-native';
type ViewAnimation = Pick<typeof import('react-native').Animated, 'Value' | 'View' | 'spring' | 'timing'>;
const implementation = require('react-native-web/dist/vendor/react-native/Animated/AnimatedImplementation').default;
const View = require('react-native-web/dist/vendor/react-native/Animated/components/AnimatedView').default;
export const Animated: ViewAnimation = {...implementation, View};
export {PanResponder};
