import type { display_cert, member_cert_summary_ext } from '@/types/cert';
import type { user_detail } from '@/types/user';
import type { CertColumn } from '@/utility/certTable';
import Header from '@components/Header';
import colors, { textColorForBackground } from '@styles/colors';
import { useQueryClient } from '@tanstack/react-query';
import _ from 'lodash';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import UserModal from '@/components/modals/UserModal';
import useStatusBarColor from '@/hooks/useStatusBarColor';
import { memberListQueryKey, teamCertsQueryKey, useMemberListQuery, useTeamCertsQuery } from '@/remote/query';
import { elements } from '@/styles/elements';
import {
  buildCertColumns,
  computeCertColumnWidths,
  FIXED_CERT_COLUMNS,
  getCertCellValue,
} from '@/utility/certTable';

function Page() {
  const [direction, setDirection] = useState<'asc' | 'desc' | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<user_detail | null>(null);
  const { fontScale } = useWindowDimensions();
  useStatusBarColor();

  const queryClient = useQueryClient();
  const certQuery = useTeamCertsQuery();
  const memberQuery = useMemberListQuery();

  const certColumns = useMemo(() => buildCertColumns(certQuery.data), [certQuery.data]);
  const allColumns = useMemo(() => [...FIXED_CERT_COLUMNS, ...certColumns], [certColumns]);

  const unsortedData = useMemo<member_cert_summary_ext[]>(() => {
    if (!certQuery.data) {
      return [];
    }
    return certQuery.data.map((item) => {
      const user = memberQuery.data?.find(u => u.id === item.id);
      return {
        ...item,
        user,
        username: user?.username,
      };
    });
  }, [certQuery.data, memberQuery.data]);

  const columnWidths = useMemo(
    () => computeCertColumnWidths(allColumns, unsortedData, fontScale),
    [allColumns, fontScale, unsortedData],
  );

  const tableData = useMemo(() => {
    if (!selectedColumn || !direction) {
      return unsortedData;
    }
    const sortColumn = allColumns.find(col => col.id === selectedColumn);
    if (!sortColumn) {
      return unsortedData;
    }
    return _.orderBy(
      unsortedData,
      [row => getCertCellValue(row, sortColumn) ?? ''],
      [direction],
    );
  }, [allColumns, direction, selectedColumn, unsortedData]);

  const sortTable = useCallback(
    (columnId: string) => {
      if (columnId === selectedColumn) {
        setDirection(prev => (prev === 'desc' ? 'asc' : 'desc'));
      }
      else {
        setDirection('asc');
      }
      setSelectedColumn(columnId);
    },
    [selectedColumn],
  );

  const arrowRotation = useMemo(
    () => ({
      transform: [{ rotate: direction === 'desc' ? '270deg' : '90deg' }],
    }),
    [direction],
  );

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: teamCertsQueryKey });
    queryClient.invalidateQueries({ queryKey: memberListQueryKey });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onClose = useCallback(() => {
    setSelectedUser(null);
  }, []);

  const tableHeader = useMemo(
    () => (
      <View style={styles.tableHeader}>
        {allColumns.map((column, index) => (
          <TouchableOpacity
            key={column.id}
            onPress={() => sortTable(column.id)}
            style={[styles.columnHeader, { width: columnWidths[index] }]}
          >
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={styles.columnHeaderTxt}
            >
              {column.label}
            </Text>
            {selectedColumn === column.id && (
              <Image
                style={[styles.arrowImage, arrowRotation]}
                source={require('@assets/icons/back.png')}
              />
            )}
          </TouchableOpacity>
        ))}
      </View>
    ),
    [allColumns, arrowRotation, columnWidths, selectedColumn, sortTable],
  );

  const renderCert = useCallback(
    (certs: display_cert[] | undefined, column: CertColumn, columnIndex: number) => {
      const cert = certs?.find(c => c.type === column.key);
      return (
        <View
          key={column.id}
          style={[styles.cell, {
            width: columnWidths[columnIndex],
            backgroundColor: cert?.color,
          }]}
        >
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.cellTxt, {
              color: cert?.color ? textColorForBackground(cert.color) : colors.primaryText,
            }]}
          >
            {cert?.description}
          </Text>
        </View>
      );
    },
    [columnWidths],
  );

  const renderRow = useCallback(
    ({ item }: { item: member_cert_summary_ext }) => (
      <View style={styles.rowContainer}>
        <TouchableOpacity
          activeOpacity={0.5}
          onPress={() => setSelectedUser(item.user ?? null)}
          style={[styles.cell, { width: columnWidths[0] }]}
        >
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.columnFirstTxt}
          >
            {item.full_name}
          </Text>
        </TouchableOpacity>
        <View style={[styles.cell, { width: columnWidths[1] }]}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.cellTxt}
          >
            {item.username}
          </Text>
        </View>
        <View style={[styles.cell, { width: columnWidths[2] }]}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.cellTxt}
          >
            {item.status}
          </Text>
        </View>
        {certColumns.map((column, colIndex) =>
          renderCert(item.certs, column, FIXED_CERT_COLUMNS.length + colIndex),
        )}
      </View>
    ),
    [certColumns, columnWidths, renderCert],
  );

  if (!tableData.length) {
    return (
      <SafeAreaView style={styles.containerTop}>
        <Header title="Certs" backButton />
        <Text style={elements.mediumText}>Loading...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.containerTop}>
      <Header title="Certs" backButton />

      <View style={styles.container}>
        <ScrollView horizontal>
          <FlatList
            contentContainerStyle={{ paddingBottom: 100 }}
            data={tableData}
            extraData={columnWidths}
            keyExtractor={item => item.id.toString()}
            ListHeaderComponent={tableHeader}
            stickyHeaderIndices={[0]}
            renderItem={renderRow}
          />
        </ScrollView>
      </View>

      {!!selectedUser && (<UserModal user={selectedUser} onCancel={onClose} />)}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  containerTop: {
    flex: 1,
    backgroundColor: colors.primaryBg,
  },

  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.secondaryBg,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: colors.secondaryBg,
  },
  columnHeaderTxt: {
    flexShrink: 1,
    fontWeight: '800',
    color: colors.primaryText,
  },
  columnFirstTxt: {
    fontWeight: '600',
    color: colors.primaryText,
  },
  cell: {
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.secondaryBg,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  cellTxt: {
    fontWeight: '400',
    color: colors.primaryText,
  },
  container: {
    width: '100%',
    height: '100%',
    padding: 5,
  },
  tableHeader: {
    flexDirection: 'row',
  },
  rowContainer: {
    flexDirection: 'row',
  },
  arrowImage: {
    height: 16,
    width: 16,
    flexShrink: 0,
  },
});

export default Page;
