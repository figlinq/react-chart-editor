import {mount} from 'enzyme';
import 'lib/test-utils';
import SymbolSelector from '../SymbolSelector';

const SYMBOLS = [
  {value: 'circle', label: 'M3,0A3,3 0 1,1 0,-3A3,3 0 0,1 3,0Z'},
  {value: 'square', label: 'M3,3H-3V-3H3Z'},
  {value: 'circle-open', label: 'M3,0A3,3 0 1,1 0,-3A3,3 0 0,1 3,0Z', fill: 'none'},
];

describe('<SymbolSelector> widget', () => {
  const render = (props = {}) =>
    mount(
      <SymbolSelector
        markerColor="#1f77b4"
        borderColor="#444"
        value="circle"
        symbolOptions={SYMBOLS}
        onChange={jest.fn()}
        {...props}
      />
    );

  it('shows the symbol and the caret in one toggle row (styled as a flex row)', () => {
    const toggle = render().find('.symbol-selector > .symbol-selector__toggle');
    expect(toggle).toHaveLength(1);
    // The option span's class matches the stylesheet (it was symbol-selector__toggle_option).
    expect(toggle.childAt(0).hasClass('symbol-selector__toggle__option')).toBe(true);
    expect(toggle.find('.symbol-selector__toggle__option path')).toHaveLength(1);
    expect(toggle.find('svg.symbol-selector__toggle__caret')).toHaveLength(1);
  });

  it('opens a wrapped grid of every symbol and picks one', () => {
    const onChange = jest.fn();
    const wrapper = render({onChange});
    expect(wrapper.find('.symbol-selector__options')).toHaveLength(0);
    wrapper.find('.symbol-selector__toggle').simulate('click');
    const items = wrapper.find('.symbol-selector__options .symbol-selector__item');
    expect(items).toHaveLength(SYMBOLS.length);
    items.at(1).simulate('click');
    expect(onChange).toHaveBeenCalledWith('square');
  });

  it('shows a dash for an unknown symbol', () => {
    const option = render({value: 'nope'}).find('.symbol-selector__toggle__option');
    expect(option.text()).toBe('-');
  });
});
