import type { CalendarProps } from '@marceloterreiro/flash-calendar';
import type { event } from '@/types/event';
import type { patrol } from '@/types/patrol';
import {
  Calendar,
  useCalendar,
} from '@marceloterreiro/flash-calendar';
import { uppercaseFirstLetter } from '@marceloterreiro/flash-calendar/src/helpers/strings';
import { memo } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { CustomCalendarButton } from '@/components/calendar/CustomCalendarButton';
import { CustomCalendarItemDay } from './CustomCalendarItemDay';

interface CustomCalendarProps extends CalendarProps {
  events: Map<string, event[]>;
  patrols: Map<string, patrol[]>;
  onPreviousMonthPress: () => void;
  onNextMonthPress: () => void;
}

export const CustomCalendar = memo(
  ({
    events,
    patrols,
    onPreviousMonthPress,
    onNextMonthPress,
    onCalendarDayPress,
    calendarRowVerticalSpacing = 8,
    calendarRowHorizontalSpacing = 8,
    theme,
    calendarDayHeight = 48,
    calendarWeekHeaderHeight = calendarDayHeight,

    ...buildCalendarParams
  }: CustomCalendarProps) => {
    const { calendarRowMonth, weeksList, weekDaysList }
      = useCalendar(buildCalendarParams);

    return (
      <Calendar.VStack alignItems="center" spacing={calendarRowVerticalSpacing}>

        <Calendar.HStack
          alignItems="center"
          justifyContent="space-around"
          spacing={8}
          style={theme?.rowMonth?.container}
          width="100%"
        >
          <CustomCalendarButton onPress={onPreviousMonthPress}>{'<<'}</CustomCalendarButton>
          <Text
            style={[styles.monthText, theme?.rowMonth?.content]}
            numberOfLines={Platform.OS === 'ios' ? 1 : undefined}
            adjustsFontSizeToFit
          >
            {uppercaseFirstLetter(calendarRowMonth)}
          </Text>
          <CustomCalendarButton onPress={onNextMonthPress}>{'>>'}</CustomCalendarButton>
        </Calendar.HStack>

        <Calendar.Row.Week spacing={8} theme={theme?.rowWeek}>
          {weekDaysList.map((weekDay, i) => (
            <Calendar.Item.WeekName
              height={calendarWeekHeaderHeight}
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              theme={theme?.itemWeekName}
            >
              {weekDay}
            </Calendar.Item.WeekName>
          ))}
        </Calendar.Row.Week>
        {weeksList.map((week, index) => (
          // eslint-disable-next-line react/no-array-index-key
          <Calendar.Row.Week key={index}>
            {week.map((dayProps) => {
              if (dayProps.isDifferentMonth) {
                return (
                  <Calendar.Item.Day.Container
                    dayHeight={calendarDayHeight}
                    daySpacing={calendarRowHorizontalSpacing}
                    isStartOfWeek={dayProps.isStartOfWeek}
                    key={dayProps.id}
                    theme={theme?.itemDayContainer}
                  >
                    <Calendar.Item.Empty
                      height={calendarDayHeight}
                      theme={theme?.itemEmpty}
                    />
                  </Calendar.Item.Day.Container>
                );
              }

              return (
                <CustomCalendarItemDay
                  containerTheme={theme?.itemDayContainer}
                  theme={theme?.itemDay}
                  dayHeight={calendarDayHeight}
                  daySpacing={calendarRowHorizontalSpacing}
                  key={dayProps.id}
                  metadata={dayProps}
                  onPress={onCalendarDayPress}
                  events={events[dayProps.id]}
                  patrols={patrols[dayProps.id]}
                >
                  {dayProps.displayLabel}
                </CustomCalendarItemDay>
              );
            })}
          </Calendar.Row.Week>
        ))}
      </Calendar.VStack>
    );
  },
);

const styles = StyleSheet.create({
  monthText: {
    flexShrink: 1,
    minWidth: 0,
    textAlign: 'center',
  },
});

export default CustomCalendar;
