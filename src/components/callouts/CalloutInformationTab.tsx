import type { callout } from '@/types/callout';
import InformationField from '@components/fields/InformationField';
import InformationTray from '@components/fields/InformationTray';
import LocationField from '@components/fields/LocationField';
import TextAreaField from '@components/fields/TextAreaField';
import colors from '@styles/colors';
import { elements } from '@styles/elements';
import { getFullDateTimeString } from '@utility/dateHelper';
import { router } from 'expo-router';
import { View } from 'react-native';
import InformationPhoneField from '@/components/fields/InformationPhoneField';
import { useCalloutResponsesAvailableMap } from '@/remote/query';
import { colorForResponseType, textForCalloutStatus } from '@/types/calloutSummary';
import { calloutStatus } from '@/types/enums';
import { locationIsSet } from '@/types/location';

interface CalloutInformationTabProps {
  callout: callout;
};

function CalloutInformationTab({ callout }: CalloutInformationTabProps) {
  const calloutResponseMap = useCalloutResponsesAvailableMap();
  const showEdit: boolean = callout.status !== calloutStatus.ARCHIVED;

  const editDetailsPressed = () => {
    console.log('edit details');
    router.navigate({ pathname: '/edit-callout', params: { id: callout.id?.toString() } });
  };

  return (
    <>
      <InformationTray
        title="Details"
        titleBarColor={colors.red}
        editButton={showEdit}
        onEditPress={editDetailsPressed}
      >
        <View style={{ marginTop: 8 }} />
        {!!callout.title
          && <TextAreaField value={callout.title} valueColor={colors.secondaryYellow} />}
        {!!callout.created_at
          && (
            <InformationField
              title="Time of Dispatch"
              value={getFullDateTimeString(callout.created_at)}
            />
          )}
        <View style={elements.informationDiv} />
        <InformationField
          title="Type"
          value={callout.operation_type}
        />
        <View style={elements.informationDiv} />
        {!!callout.subject
          && (
            <InformationField
              title="Subject"
              value={callout.subject}
            />
          )}
        {!!callout.subject_contact
          && (
            <InformationPhoneField
              value={callout.subject_contact}
            />
          )}
        {(!!callout.subject || !!callout.subject_contact)
          && <View style={elements.informationDiv} />}
        {!!callout.informant
          && (
            <InformationField
              title="Informant"
              value={callout.informant}
            />
          )}
        {!!callout.informant_contact
          && (
            <InformationPhoneField
              value={callout.informant_contact}
            />
          )}
        {(!!callout.informant || !!callout.informant_contact)
          && <View style={elements.informationDiv} />}
        {!!callout.radio_channel
          && (
            <InformationField
              title="Primary SAR Frequency"
              value={callout.radio_channel}
            />
          )}
        {!!callout.additional_radio_channels?.length
          && (
            <InformationField
              title="Other Radio Channels"
              value={callout.additional_radio_channels.join(', ')}
            />
          )}
        {!!callout.notifications_made?.length
          && (
            <InformationField
              title="Notifications Made"
              value={callout.notifications_made.join(', ')}
            />
          )}
        {!!callout.handling_unit
          && (
            <InformationField
              title="Handling Unit / Tag #"
              value={callout.handling_unit}
            />
          )}
        {!!callout.description && (
          <>
            <View style={elements.informationDiv} />
            <TextAreaField
              title="Circumstances"
              value={callout.description}
              valueColor={colors.secondaryYellow}
            />
          </>
        )}
        {!!callout.resolution && (
          <>
            <View style={elements.informationDiv} />
            <TextAreaField
              title="Resolution"
              value={callout.resolution}
              valueColor={colors.secondaryYellow}
            />
          </>
        )}
        <View style={{ height: 10 }} />
      </InformationTray>
      {!!callout.location && (locationIsSet(callout.location) || callout.location?.text)
        && (
          <InformationTray
            title="Location"
            titleBarColor={colors.blue}
            editButton={showEdit}
            onEditPress={editDetailsPressed}
          >
            <LocationField location={callout.location} />
          </InformationTray>
        )}
      <InformationTray
        title="Additional Information"
        titleBarColor={colors.secondaryYellow}
        titleTextColor={colors.black}
        editButton={showEdit}
        onEditPress={editDetailsPressed}
      >
        <View style={{ marginTop: 8 }} />
        <InformationField
          title="Status"
          value={textForCalloutStatus(callout.status)}
        />
        <View style={elements.informationDiv} />
        {!!callout.my_response
          && (
            <>
              <InformationField
                title="My Response"
                value={callout.my_response}
                valueColor={colorForResponseType(callout.my_response, calloutResponseMap)}
              />

              <View style={elements.informationDiv} />
            </>
          )}
        {!!callout.created_by
          && (
            <InformationField
              title="Callout Created by"
              value={callout.created_by.full_name}
            />
          )}
        <View style={{ height: 10 }} />
      </InformationTray>

      <View style={{ height: 100 }} />
    </>
  );
}

export default CalloutInformationTab;
