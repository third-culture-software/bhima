/* global inject */

describe('test/client-unit/components/bhRoomAssign', () => {
  const wardA = { uuid : 'ward-a', name : 'Ward A' };
  const wardB = { uuid : 'ward-b', name : 'Ward B' };
  const roomA = { uuid : 'room-a', label : 'Room A', ward_uuid : wardA.uuid };
  const roomB = { uuid : 'room-b', label : 'Room B', ward_uuid : wardA.uuid };
  const emptyRoom = { uuid : 'room-c', label : 'Room C', ward_uuid : wardA.uuid };

  const bedsByRoom = {
    [roomA.uuid] : [{ id : 1, label : 'Bed 1' }, { id : 2, label : 'Bed 2' }],
    [roomB.uuid] : [{ id : 3, label : 'Bed 3' }],
    [emptyRoom.uuid] : [],
  };

  beforeEach(module(
    'pascalprecht.translate',
    'ngStorage',
    'ngMessages',
    'ngSanitize',
    'ui.bootstrap',
    'ui.select',
    'angularMoment',
    'tmh.dynamicLocale',
    'bhima.services',
    'bhima.components',
    'bhima.constants',
    'templates',
    'ui.router',
  ));

  let $scope;
  let $ctrl;

  // the values that the parent component holds and sends to the server
  const selected = () => ({ room_uuid : $scope.bed.room_uuid, id : $scope.bed.id });

  const select = (action) => {
    action();
    $scope.$digest();
  };

  beforeEach(inject((_$rootScope_, _$compile_, _$q_, _WardService_, _RoomService_, _BedService_) => {
    _WardService_.read = () => _$q_.resolve([wardA, wardB]);
    _RoomService_.read = () => _$q_.resolve([roomA, roomB, emptyRoom]);
    _BedService_.read = (id, params) => _$q_.resolve(bedsByRoom[params.room_uuid].map(bed => ({ ...bed })));

    $scope = _$rootScope_.$new();
    $scope.onSelect = bed => { $scope.bed = bed; };

    const element = _$compile_('<bh-room-assign on-select-callback="onSelect(bed)"></bh-room-assign>')($scope);
    $scope.$digest();
    $ctrl = element.controller('bhRoomAssign');

    select(() => $ctrl.onSelectWard(wardA));
    select(() => $ctrl.onSelectRoom(roomA));
  }));

  it('assigns the first bed of the selected room', () => {
    expect(selected()).to.deep.equal({ room_uuid : roomA.uuid, id : 1 });
  });

  it('replaces the bed when another room is selected', () => {
    select(() => $ctrl.onSelectRoom(roomB));
    expect(selected()).to.deep.equal({ room_uuid : roomB.uuid, id : 3 });
  });

  it('does not keep the bed when the other room has no free bed', () => {
    select(() => $ctrl.onSelectRoom(emptyRoom));
    expect(selected()).to.deep.equal({ room_uuid : emptyRoom.uuid, id : undefined });
  });

  it('clears the room and the bed when another ward is selected', () => {
    select(() => $ctrl.onSelectWard(wardB));
    expect(selected()).to.deep.equal({ room_uuid : undefined, id : undefined });
  });

  it('asks for a new bed when the bed is selected manually', () => {
    select(() => $ctrl.onSelectAuto());
    select(() => $ctrl.onSelectBed(bedsByRoom[roomA.uuid][1]));
    expect(selected()).to.deep.equal({ room_uuid : roomA.uuid, id : 2 });

    select(() => $ctrl.onSelectRoom(roomB));
    expect(selected()).to.deep.equal({ room_uuid : roomB.uuid, id : undefined });
  });
});
