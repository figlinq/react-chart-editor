import PropTypes from 'prop-types';
import {DataSelector, Radio, Numeric, MultiColorPicker} from '../index';
import RadioBlocks from '../widgets/RadioBlocks';
import Field from './Field';
import {connectToContainer} from 'lib';

// Plotly's error bar attributes that hold data, read only when type is 'data'.
const DATA_ATTRS = ['array', 'arrayminus'];
const NO_DATA_TYPES = ['percent', 'constant', 'sqrt'];

/*
 * The update for an error bar type, one key per attribute path.
 * - A type without data (percent, constant, sqrt) clears array and arrayminus
 *   (null deletes them): that type does not read them, and a stale array would
 *   stay in the figure as raw data. The column references (arraysrc,
 *   arrayminussrc) stay, so a switch back to data brings the columns back.
 * - A switch to data takes the numbers of the trace's columns from
 *   dataSources, as the Custom Data field does; without a column that field
 *   asks for one.
 * `source`: {bars: the trace's own container, dataSources, toSrc, traceType}.
 */
export const errorBarTypeUpdate = (attr, type, source = {}) => {
  const update = {[`${attr}.type`]: type};
  if (NO_DATA_TYPES.includes(type)) {
    DATA_ATTRS.forEach((key) => {
      update[`${attr}.${key}`] = null;
    });
  }
  const {bars, dataSources, toSrc, traceType} = source;
  if (type === 'data' && bars && dataSources) {
    DATA_ATTRS.forEach((key) => {
      const src = bars[`${key}src`];
      const column = src && dataSources[toSrc ? toSrc(src, traceType) : src];
      if (Array.isArray(column)) {
        update[`${attr}.${key}`] = column;
      }
    });
  }
  return update;
};

/*
 * The update for an error bar mode (hidden, symmetric, asymmetric): only the
 * attributes it changes, one key per attribute path. It never writes the
 * container copied from Plotly's computed trace (fullValue): that copy holds a
 * column's numbers in array/arrayminus but not arraysrc/arrayminussrc, so the
 * trace would lose its column references and keep the numbers as raw data
 * (figlinq/streambed#1688).
 */
export const errorBarModeUpdate = (attr, mode, fullValue = {}) => {
  if (mode === 'hidden') {
    return {[`${attr}.visible`]: false};
  }
  const update = {[`${attr}.visible`]: true, [`${attr}.symmetric`]: mode === 'symmetric'};
  if (mode === 'asymmetric' && fullValue && fullValue.type === 'sqrt') {
    // sqrt has no asymmetric form (Plotly ignores symmetric for it).
    Object.assign(update, errorBarTypeUpdate(attr, 'percent'));
  }
  return update;
};

const ErrorBars = (props, {localize: _, dataSources, srcConverters}) => {
  const updatePlot = (value) => {
    if (props.updateContainer) {
      props.updateContainer(errorBarModeUpdate(props.attr, value, props.fullValue));
    }
  };

  const setType = (type) => {
    if (props.updateContainer) {
      const trace = props.container || {};
      props.updateContainer(
        errorBarTypeUpdate(props.attr, type, {
          bars: trace[props.attr],
          dataSources,
          toSrc: srcConverters ? srcConverters.toSrc : null,
          traceType: trace.type,
        })
      );
    }
  };

  const getMode = () => {
    let mode;

    if (!props.fullValue.visible) {
      mode = 'hidden';
    }

    if (
      props.fullValue.visible &&
      (props.fullValue.symmetric || typeof props.fullValue.symmetric === 'undefined')
    ) {
      // when props.fullValue.type === 'sqrt',
      // then props.fullValue.symmetric is undefined, but 'sqrt' is only
      // applicable when we want symmetric error bars
      // https://github.com/plotly/plotly.js/issues/2359
      mode = 'symmetric';
    }

    if (props.fullValue.visible && props.fullValue.symmetric === false) {
      // it has to be explicitly set to false, because we don't want it to catch
      // cases when it's undefined
      mode = 'asymmetric';
    }

    return mode;
  };

  const renderModeSelector = () => (
    <Field>
      <RadioBlocks
        alignment="center"
        onOptionChange={updatePlot}
        activeOption={getMode()}
        options={[
          {
            label: _('None'),
            value: 'hidden',
          },
          {
            label: _('Symmetric'),
            value: 'symmetric',
          },
          {
            label: _('Asymmetric'),
            value: 'asymmetric',
          },
        ]}
      />
    </Field>
  );
  const renderErrorBarControls = () => {
    const mode = getMode();
    const showCustomDataControl = props.fullValue.type === 'data';
    const styleAttrs = (
      <>
        <Radio
          label={_('Copy Y Style')}
          attr={`${props.attr}.copy_ystyle`}
          options={[
            {
              label: _('Yes'),
              value: true,
            },
            {
              label: _('No'),
              value: false,
            },
          ]}
        />
        <Radio
          label={_('Copy Z Style')}
          attr={`${props.attr}.copy_zstyle`}
          options={[
            {
              label: _('Yes'),
              value: true,
            },
            {
              label: _('No'),
              value: false,
            },
          ]}
        />
        <MultiColorPicker label={_('Color')} attr={`${props.attr}.color`} />
        <Numeric label={_('Thickness')} attr={`${props.attr}.thickness`} />
        <Numeric label={_('Crossbar Width')} attr={`${props.attr}.width`} />
      </>
    );

    if (mode === 'symmetric') {
      return (
        <>
          <Radio
            label={_('Error Type')}
            attr={`${props.attr}.type`}
            updatePlot={setType}
            options={[
              {
                label: _('%'),
                value: 'percent',
              },
              {
                label: _('Constant'),
                value: 'constant',
              },
              {
                label: _('√'),
                value: 'sqrt',
              },
              {
                label: _('Data'),
                value: 'data',
              },
            ]}
          />
          <Numeric label={_('Value')} attr={`${props.attr}.value`} />
          {showCustomDataControl ? (
            <DataSelector label={_('Custom Data')} attr={`${props.attr}.array`} />
          ) : null}
          {styleAttrs}
        </>
      );
    }

    if (mode === 'asymmetric') {
      return (
        <>
          <Radio
            label={_('Error Type')}
            attr={`${props.attr}.type`}
            updatePlot={setType}
            options={[
              {
                label: _('%'),
                value: 'percent',
              },
              {
                label: _('Constant'),
                value: 'constant',
              },
              {
                label: _('Data'),
                value: 'data',
              },
            ]}
          />
          <Numeric label={_('Value')} attr={`${props.attr}.value`} />
          <Numeric label={_('Value (-)')} attr={`${props.attr}.valueminus`} />
          {showCustomDataControl ? (
            <>
              <DataSelector label={_('Error (+)')} attr={`${props.attr}.array`} />
              <DataSelector label={_('Error (-)')} attr={`${props.attr}.arrayminus`} />
            </>
          ) : null}
          {styleAttrs}
        </>
      );
    }

    return null;
  };

  return (
    <>
      {renderModeSelector()}
      {renderErrorBarControls()}
    </>
  );
};

ErrorBars.propTypes = {
  attr: PropTypes.string,
  container: PropTypes.object,
  fullValue: PropTypes.object,
  updateContainer: PropTypes.func,
};

ErrorBars.contextTypes = {
  localize: PropTypes.func,
  dataSources: PropTypes.object,
  srcConverters: PropTypes.shape({
    toSrc: PropTypes.func.isRequired,
    fromSrc: PropTypes.func.isRequired,
  }),
};

export default connectToContainer(ErrorBars);
