/* eslint-disable no-magic-numbers */
/*
 * Error Bars field (figlinq/streambed#1688): its mode buttons and its type
 * radio write only the attributes they change, so a trace keeps its column
 * references (arraysrc, arrayminussrc). Real EditorControls and Plotly.
 */
import ErrorBars, {errorBarModeUpdate, errorBarTypeUpdate} from '../ErrorBars';
import {PlotlySection} from '../../containers';
import {TestEditor, plotly, setupGraphDiv} from 'lib/test-utils';
import {connectTraceToPlot} from 'lib';
import {EDITOR_ACTIONS} from 'lib/constants';
import {mount} from 'enzyme';
import DropdownWidget from '../../widgets/Dropdown';
import {UnconnectedRadio} from '../Radio';

const Trace = connectTraceToPlot(PlotlySection);

const PLUS = 'sd';
const MINUS = 'sdLow';
const DATA_SOURCES = {
  x1: ['a', 'b', 'c'],
  y1: [4, 5, 6],
  [PLUS]: [1, 2, 3],
  [MINUS]: [0.5, 0.5, 0.5],
};
const DATA_SOURCE_OPTIONS = [
  {label: 'SD', value: PLUS},
  {label: 'SD low', value: MINUS},
];
const SRC_KEYS = ['array', 'arrayminus', 'arraysrc', 'arrayminussrc'];
const NO_DATA_TYPES = ['percent', 'constant', 'sqrt'];

// Error bars bound to columns, as a saved plot opens in the editor: the
// reference and, next to it, the column's numbers.
const fromColumn = (asymmetric = false) => ({
  type: 'data',
  visible: true,
  array: DATA_SOURCES[PLUS],
  arraysrc: PLUS,
  ...(asymmetric ? {symmetric: false, arrayminus: DATA_SOURCES[MINUS], arrayminussrc: MINUS} : {}),
});

const bar = (more = {}) => ({
  type: 'bar',
  x: DATA_SOURCES.x1,
  xsrc: 'x1',
  y: DATA_SOURCES.y1,
  ysrc: 'y1',
  ...more,
});

// The editor as a host mounts it: each update is applied to gd.data, Plotly
// recomputes _fullData and the editor renders again.
function open(trace, attr) {
  const graphDiv = setupGraphDiv({data: [trace], layout: {}});
  const payloads = [];
  const onUpdate = (data, layout) => {
    plotly.react(graphDiv, data, layout);
  };
  const wrapper = mount(
    <TestEditor
      plotly={plotly}
      graphDiv={graphDiv}
      dataSources={DATA_SOURCES}
      dataSourceOptions={DATA_SOURCE_OPTIONS}
      beforeUpdateTraces={(payload) => payloads.push(JSON.parse(JSON.stringify(payload)))}
      onUpdate={onUpdate}
    >
      <Trace traceIndexes={[0]}>
        <ErrorBars attr={attr} />
      </Trace>
    </TestEditor>
  );
  const refresh = () => {
    wrapper.setProps({graphDiv});
    wrapper.update();
  };
  const click = (radioLabel, optionLabel) => {
    const groups = wrapper.find('.radio-block');
    const group = radioLabel
      ? wrapper
          .find(UnconnectedRadio)
          .filterWhere((r) => r.prop('label') === radioLabel)
          .first()
          .find('.radio-block')
      : groups.first();
    group
      .find('.radio-block__option')
      .filterWhere((o) => o.text() === optionLabel)
      .first()
      .simulate('click');
    refresh();
  };
  return {
    graphDiv,
    payloads,
    editor: () => wrapper.instance(),
    pickColumn: (value) => {
      wrapper.find(DropdownWidget).first().prop('onChange')(value);
      refresh();
    },
    columnFieldShown: () => wrapper.find(DropdownWidget).length === 1,
    refresh,
    setMode: (label) => click(null, label),
    setType: (label) => click('Error Type', label),
    unmount: () => wrapper.unmount(),
  };
}

const MODES = {hidden: 'None', symmetric: 'Symmetric', asymmetric: 'Asymmetric'};
const TYPES = {percent: '%', constant: 'Constant', sqrt: '√', data: 'Data'};

describe('<ErrorBars>', () => {
  ['error_y', 'error_x'].forEach((attr) => {
    describe(attr, () => {
      describe('mode buttons write only the attributes they change', () => {
        it.each([
          ['hidden', {[`${attr}.visible`]: false}],
          ['symmetric', {[`${attr}.visible`]: true, [`${attr}.symmetric`]: true}],
          ['asymmetric', {[`${attr}.visible`]: true, [`${attr}.symmetric`]: false}],
        ])('%s, on bars from a column: payload and arraysrc kept', (mode, expected) => {
          const ed = open(bar({[attr]: fromColumn()}), attr);
          ed.setMode(MODES[mode]);
          expect(ed.payloads).toEqual([{update: expected, traceIndexes: [0]}]);
          const bars = ed.graphDiv.data[0][attr];
          expect(bars.arraysrc).toBe(PLUS);
          expect(bars.type).toBe('data');
          expect(bars.visible).toBe(mode !== 'hidden');
          ed.unmount();
        });

        it.each(['symmetric', 'asymmetric'])('%s on a trace without bars', (mode) => {
          const ed = open(bar(), attr);
          ed.setMode(MODES[mode]);
          expect(ed.payloads[0].update).toEqual({
            [`${attr}.visible`]: true,
            [`${attr}.symmetric`]: mode === 'symmetric',
          });
          expect(ed.graphDiv._fullData[0][attr]).toMatchObject({visible: true, type: 'percent'});
          SRC_KEYS.forEach((key) => expect(ed.graphDiv.data[0][attr][key]).toBeUndefined());
          ed.unmount();
        });

        it('asymmetric bars from two columns, then symmetric and back: both columns stay', () => {
          const ed = open(bar({[attr]: fromColumn(true)}), attr);
          ed.setMode(MODES.symmetric);
          ed.setMode(MODES.asymmetric);
          expect(ed.graphDiv.data[0][attr]).toMatchObject({
            symmetric: false,
            arraysrc: PLUS,
            arrayminussrc: MINUS,
          });
          ed.payloads.forEach(({update}) =>
            Object.keys(update).forEach((key) => expect(key).not.toMatch(/array/))
          );
          ed.unmount();
        });

        it('hidden, then shown again: the column is still read', () => {
          const ed = open(bar({[attr]: fromColumn()}), attr);
          ed.setMode(MODES.hidden);
          ed.setMode(MODES.symmetric);
          expect(ed.graphDiv.data[0][attr].arraysrc).toBe(PLUS);
          expect(ed.graphDiv._fullData[0][attr]).toMatchObject({visible: true, type: 'data'});
          ed.unmount();
        });

        it('asymmetric from sqrt: becomes percent, which has an asymmetric form', () => {
          const ed = open(bar({[attr]: {visible: true, type: 'sqrt'}}), attr);
          ed.setMode(MODES.asymmetric);
          expect(ed.payloads[0].update).toEqual({
            [`${attr}.visible`]: true,
            [`${attr}.symmetric`]: false,
            ...errorBarTypeUpdate(attr, 'percent'),
          });
          expect(ed.graphDiv._fullData[0][attr]).toMatchObject({type: 'percent', symmetric: false});
          ed.unmount();
        });
      });

      describe('type radio', () => {
        it.each(NO_DATA_TYPES)(
          'symmetric bars from a column, then %s: arrays cleared, column references kept',
          (type) => {
            const ed = open(bar({[attr]: fromColumn()}), attr);
            ed.setType(TYPES[type]);
            expect(ed.payloads).toEqual([
              {
                update: {
                  [`${attr}.type`]: type,
                  [`${attr}.array`]: null,
                  [`${attr}.arrayminus`]: null,
                },
                traceIndexes: [0],
              },
            ]);
            const bars = ed.graphDiv.data[0][attr];
            expect(bars.array).toBeUndefined();
            expect(bars.arrayminus).toBeUndefined();
            expect(bars.arraysrc).toBe(PLUS);
            expect(bars.type).toBe(type);
            ed.unmount();
          }
        );

        it.each(['percent', 'constant'])(
          'asymmetric bars from two columns, then %s: both arrays cleared, both references kept',
          (type) => {
            const ed = open(bar({[attr]: fromColumn(true)}), attr);
            ed.setType(TYPES[type]);
            const bars = ed.graphDiv.data[0][attr];
            expect(bars.array).toBeUndefined();
            expect(bars.arrayminus).toBeUndefined();
            expect(bars).toMatchObject({arraysrc: PLUS, arrayminussrc: MINUS});
            expect(ed.graphDiv._fullData[0][attr]).toMatchObject({type, symmetric: false});
            ed.unmount();
          }
        );

        it.each(NO_DATA_TYPES)('data, then %s, then data: the column comes back', (type) => {
          const ed = open(bar({[attr]: fromColumn()}), attr);
          ed.setType(TYPES[type]);
          ed.setType(TYPES.data);
          expect(ed.payloads[1].update).toEqual({
            [`${attr}.type`]: 'data',
            [`${attr}.array`]: DATA_SOURCES[PLUS],
          });
          expect(ed.graphDiv.data[0][attr]).toMatchObject({
            type: 'data',
            arraysrc: PLUS,
            array: DATA_SOURCES[PLUS],
          });
          expect(ed.graphDiv._fullData[0][attr].array).toEqual(DATA_SOURCES[PLUS]);
          ed.unmount();
        });

        it('asymmetric data, then constant, then data: both columns come back', () => {
          const ed = open(bar({[attr]: fromColumn(true)}), attr);
          ed.setType(TYPES.constant);
          ed.setType(TYPES.data);
          expect(ed.graphDiv.data[0][attr]).toEqual(fromColumn(true));
          ed.unmount();
        });

        it.each(NO_DATA_TYPES)('fresh symmetric bars, then %s', (type) => {
          const ed = open(bar(), attr);
          ed.setMode(MODES.symmetric);
          ed.setType(TYPES[type]);
          expect(ed.payloads[1].update).toEqual(errorBarTypeUpdate(attr, type));
          expect(ed.graphDiv._fullData[0][attr]).toMatchObject({visible: true, type});
          ed.unmount();
        });

        it('switch to data: the type and the column numbers, the reference is kept', () => {
          const ed = open(bar({[attr]: {...fromColumn(), type: 'constant', value: 2}}), attr);
          ed.setType(TYPES.data);
          expect(ed.payloads[0].update).toEqual({
            [`${attr}.type`]: 'data',
            [`${attr}.array`]: DATA_SOURCES[PLUS],
          });
          expect(ed.graphDiv.data[0][attr].arraysrc).toBe(PLUS);
          ed.unmount();
        });

        it('switch to data without a column: the Custom Data field asks for one', () => {
          const ed = open(bar(), attr);
          ed.setMode(MODES.symmetric);
          ed.setType(TYPES.data);
          // eslint-disable-next-line no-undefined
          expect(ed.graphDiv.data[0][attr].arraysrc).toBeUndefined();
          expect(ed.columnFieldShown()).toBe(true);
          ed.unmount();
        });

        it('switch to data, then pick a column: the reference is written', () => {
          const ed = open(bar(), attr);
          ed.setMode(MODES.symmetric);
          ed.setType(TYPES.data);
          ed.pickColumn(PLUS);
          expect(ed.payloads[2].update).toMatchObject({
            [`${attr}.array`]: DATA_SOURCES[PLUS],
            [`${attr}.arraysrc`]: PLUS,
          });
          expect(ed.graphDiv.data[0][attr]).toMatchObject({type: 'data', arraysrc: PLUS});
          expect(ed.graphDiv._fullData[0][attr].array).toEqual(DATA_SOURCES[PLUS]);
          ed.unmount();
        });
      });

      describe('undo', () => {
        it('of a mode button restores the bars as they were', () => {
          const ed = open(bar({[attr]: fromColumn(true)}), attr);
          const before = JSON.parse(JSON.stringify(ed.graphDiv.data[0][attr]));
          ed.setMode(MODES.symmetric);
          ed.editor().undo();
          ed.refresh();
          expect(ed.graphDiv.data[0][attr]).toEqual(before);
          ed.unmount();
        });

        it('of a mode button on a trace without bars leaves no stray keys', () => {
          const ed = open(bar(), attr);
          const before = JSON.parse(JSON.stringify(ed.graphDiv.data[0]));
          ed.setMode(MODES.asymmetric);
          ed.editor().undo();
          ed.refresh();
          const after = JSON.parse(JSON.stringify(ed.graphDiv.data[0]));
          expect(Object.keys(after[attr] || {})).toEqual([]);
          delete after[attr];
          expect(after).toEqual(before);
          ed.unmount();
        });

        it('then redo replays the mode button per attribute', () => {
          const ed = open(bar({[attr]: fromColumn(true)}), attr);
          ed.setMode(MODES.symmetric);
          const done = JSON.parse(JSON.stringify(ed.graphDiv.data[0][attr]));
          ed.editor().undo();
          ed.refresh();
          ed.editor().redo();
          ed.refresh();
          expect(ed.graphDiv.data[0][attr]).toEqual(done);
          expect(done).toMatchObject({symmetric: true, arraysrc: PLUS, arrayminussrc: MINUS});
          ed.unmount();
        });

        it('of a whole-container edit (as the JSON tree writes) is a replace', () => {
          const ed = open(bar({[attr]: fromColumn()}), attr);
          const before = JSON.parse(JSON.stringify(ed.graphDiv.data[0][attr]));
          ed.editor().handleUpdate({
            type: EDITOR_ACTIONS.UPDATE_TRACES,
            payload: {update: {[attr]: {...before, valueminus: 3}}, traceIndexes: [0]},
          });
          ed.refresh();
          expect(ed.graphDiv.data[0][attr].valueminus).toBe(3);
          ed.editor().undo();
          ed.refresh();
          expect(ed.graphDiv.data[0][attr]).toEqual(before);
          ed.unmount();
        });

        it('of a switch to constant restores the columns', () => {
          const ed = open(bar({[attr]: fromColumn(true)}), attr);
          const before = JSON.parse(JSON.stringify(ed.graphDiv.data[0][attr]));
          ed.setType(TYPES.constant);
          ed.editor().undo();
          ed.refresh();
          expect(ed.graphDiv.data[0][attr]).toEqual(before);
          ed.unmount();
        });
      });
    });
  });

  describe('update helpers', () => {
    it('errorBarModeUpdate never copies the computed container', () => {
      const full = {visible: true, type: 'data', array: [1, 2], arrayminus: [3], _private: 1};
      expect(errorBarModeUpdate('error_y', 'symmetric', full)).toEqual({
        'error_y.visible': true,
        'error_y.symmetric': true,
      });
      expect(errorBarModeUpdate('error_x', 'hidden', full)).toEqual({'error_x.visible': false});
      expect(errorBarModeUpdate('error_y', 'asymmetric')).toEqual({
        'error_y.visible': true,
        'error_y.symmetric': false,
      });
    });

    it('errorBarTypeUpdate clears the arrays, not the references, for types without data', () => {
      expect(errorBarTypeUpdate('error_x', 'data')).toEqual({'error_x.type': 'data'});
      NO_DATA_TYPES.forEach((type) =>
        expect(errorBarTypeUpdate('error_x', type)).toEqual({
          'error_x.type': type,
          'error_x.array': null,
          'error_x.arrayminus': null,
        })
      );
    });

    it('errorBarTypeUpdate to data reads the columns through srcConverters', () => {
      const toSrc = (src, traceType) => `${traceType}:${src}`;
      expect(
        errorBarTypeUpdate('error_y', 'data', {
          bars: {arraysrc: 'a', arrayminussrc: 'missing'},
          dataSources: {'bar:a': [1, 2]},
          toSrc,
          traceType: 'bar',
        })
      ).toEqual({'error_y.type': 'data', 'error_y.array': [1, 2]});
    });
  });
});
