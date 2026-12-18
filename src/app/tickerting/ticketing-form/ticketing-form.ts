import { Component } from '@angular/core';
import { InputTextModule } from 'primeng/inputtext';
import { FormsModule, NgModel, NgForm, ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { FloatLabel } from 'primeng/floatlabel';
import { Select } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ButtonModule } from 'primeng/button';
import { DragAndDrop } from "../../drag-and-drop/drag-and-drop";
import { CommonModule } from '@angular/common';
import { Ticketing } from '../../services/tickerting/ticketing';
import { Assets } from '../../services/assets/assets';
import { KnowledgeBaseService } from '../../services/knowledge-base/knowledge-base';
import { Location } from '../../services/location/location';
import { ActivatedRoute } from '@angular/router';
import { ChangeDetectorRef } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ToastModule } from "primeng/toast";
import { DialogModule } from 'primeng/dialog';
// import { AiTroubleshootPanel } from '../ai-troubleshoot-panel/ai-troubleshoot-panel';





interface SelectOption {
  name: string;
  value: string;
}



@Component({
  selector: 'app-tickerting-form',
  imports: [FormsModule, InputTextModule, FloatLabel, Select, TextareaModule,
    ButtonModule, CommonModule, DragAndDrop, ToastModule, ReactiveFormsModule, DialogModule],
  templateUrl: './ticketing-form.html',
  styleUrl: './ticketing-form.css',
  providers: [MessageService]
})
export class TicketingForm {

  ticket: any = {
    ticketId: '',
    raisedBy: '',
    department: '',
    assetId: '',
    issueType: null as SelectOption | null,
    priority: 'medium',
    workCategory: null as string | null,
    detailedDesc: '',
    location: '',
    status: 'OPEN',
    departmentId: null as number | null,
    id: null as number | null,
    asset: null as any[] | null,
    photoOfIssue: '',
    updatedBy: null as string | null,
  }

  employee: any = '';
  department: any[] = [];
  assets: any[] = [];
  departmentName: string = '';
  isEditMode: boolean = false;
  ticketImage: any;
  oldTicket: any = null;
  submitting = false;
  assigning = false; 
  reassigning = false;

  userRole: string = '';

  issueType: SelectOption[] = [
    { name: 'Hardware', value: 'hardware' },
    { name: 'Software', value: 'software' },
  ]

  // Values match the documented set on Ticket.workCategory. The server
  // normalises anyway, but sending the canonical value keeps reports consistent.
  workCategoryOptions: SelectOption[] = [
    { name: 'Preventive Maintenance (PM)', value: 'PREVENTIVE_MAINTENANCE' },
    { name: 'Breakdown / Corrective', value: 'BREAKDOWN' },
    { name: 'Calibration', value: 'CALIBRATION' },
  ]



  // Priority is hidden in the form for now — every ticket is raised as MEDIUM,
  // which is what drives the SLA lookup server-side. Flip to true to bring the
  // field back; nothing else needs changing.
  showPriority = false;

  priority: SelectOption[] = [
    { name: 'Low', value: 'low' },
    { name: 'Medium', value: 'medium' },
    { name: 'High', value: 'high' }
  ]

  status = [
    { name: 'Open', value: 'OPEN' },
    { name: 'Assigned', value: 'ASSIGNED' },
    { name: 'In Progress', value: 'IN_PROGRESS' },
    { name: 'On Hold', value: 'ON_HOLD' },
    { name: 'Resolved', value: 'RESOLVED' },
    { name: 'Terminated', value: 'TERMINATED' },
    { name: 'Closed', value: 'CLOSED' },
    { name: 'Rejected', value: 'REJECTED' },
  ];

  statusOrder: string[] = [
    'OPEN',
    'ASSIGNED',
    'IN_PROGRESS',
    'ON_HOLD',
    'RESOLVED',
    'TERMINATED',
    'CLOSED',
    'REJECTED'
  ];

  showAssignDialog = false;
  showReassignDialog = false;
  showTerminateDialog = false;
  showCloseDialog = false;

  // ✅ Reactive forms (declare as class properties)
  assignForm!: FormGroup;
  reassignForm!: FormGroup;
  terminateForm!: FormGroup;
  closeForm!: FormGroup;
  employees: any[] = [];



  // Knowledge base suggestions
  kbSuggestions: any[] = [];
  kbLoading = false;
  showKbSuggestions = false;
  expandedSuggestion: number | null = null;

  private kbSuggestTimer: any;

  // Active (approved) AssetLocation row for the selected asset. Asset.currentLocation
  // is a free-text field that goes stale, so the ticket reads the location table.
  activeLocation: any = null;
  locationRows: { label: string; value: string }[] = [];
  locationLoading = false;
  locationMissing = false;
  // Edit mode: where the ticket was raised, when the asset has since moved.
  raisedAtLocation = '';
  private locationRequestAssetId: number | null = null;

  private placementTypeLabels: Record<string, string> = {
    ROOM: 'Inside a room', CORRIDOR: 'Corridor / Hallway', ENTRANCE: 'Entrance / Lobby',
    RECEPTION: 'Reception', STAIRWELL: 'Staircase / Stairwell', LIFT_LOBBY: 'Lift / Lift Lobby',
    WARD: 'Ward / Bay', PARKING: 'Parking', PERIMETER: 'Perimeter / Boundary Wall',
    ROOFTOP: 'Rooftop / Terrace', GATE: 'Gate / Barrier', RACK: 'Server / Network Rack',
    DUCT: 'Cable Duct / Shaft', MOUNTED: 'Wall / Ceiling Mounted', AREA: 'Open Area / Zone',
    OUTDOOR: 'Outdoor / Open Ground',
  };

  private mountTypeLabels: Record<string, string> = {
    WALL: 'Wall', CEILING: 'Ceiling', POLE: 'Pole / Mast', DESK: 'Desk / Table',
    FLOOR: 'Floor Stand', RACK: 'Rack Mount', PEDESTAL: 'Pedestal', TRIPOD: 'Tripod',
    GANTRY: 'Overhead Gantry / Beam', BRACKET: 'Bracket / Arm', CONCEALED: 'Concealed / In-wall',
  };

  constructor(private ticketService: Ticketing, private assetService: Assets, private route: ActivatedRoute,
    private cdr: ChangeDetectorRef, private toastService: MessageService, private fb: FormBuilder,
    private kbService: KnowledgeBaseService, private msg: MessageService, private locationService: Location) { }

  ngOnInit() {
    // reactive forms
    this.assignForm = this.fb.group({
      toEmployeeId: ['', Validators.required],
      comment: ['', Validators.required]
    });

    this.reassignForm = this.fb.group({
      toEmployeeId: ['', Validators.required],
      comment: ['', Validators.required]
    });

    this.terminateForm = this.fb.group({
      note: ['', Validators.required]
    });

    this.closeForm = this.fb.group({
      remarks: ['', Validators.required] // you can make it optional by removing required
    });
    const ticketId = this.route.snapshot.paramMap.get('id');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    this.userRole = user?.role || '';
    if (ticketId) {
      this.ticketService.getTicketById(ticketId).subscribe({
        next: (data) => {
          this.ticket = { ...data };
          this.oldTicket = { ...data };
          this.ticket.assetId = data.asset.id;
          this.assets = [
            {
              ...data.asset,
              label: `${data.asset.assetId} - ${data.asset.assetName}`,
            }
          ];
          this.ticket.issueType = data.issueType;
          this.ticket.priority = data.priority;
          this.ticket.department = data.department.name;
          this.ticket.departmentId = data.department.id;
          this.ticket.raisedBy = `${data.raisedBy.name} ${data.raisedBy.employeeID}`;
          this.ticket.location = data.location;
          this.ticket.photoOfIssue = data.photoOfIssue || '';
          this.cdr.markForCheck();
          // Show where the asset is now; the ticket keeps the location it was raised with.
          this.loadActiveLocation(data.asset.id, false);
          // Surface prior fixes for this asset as soon as the ticket opens — the
          // technician shouldn't have to retype anything to get them.
          this.fetchKbSuggestions();
        },
        error: (err) => {
          console.error('Failed to fetch ticket data', err);
        }
      });
      console.log('Edit mode detected for asset:', ticketId);
      this.isEditMode = true;
    } else {
      console.log('New ticket mode');
      if (typeof window !== 'undefined' && localStorage) {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        console.log(user);
        this.employee = `${user.employeeID} - ${user.name}`
        console.log(this.employee)
        this.ticket.raisedBy = this.employee

        // Show the last known department immediately so the field isn't blank
        // while the lookup is in flight; the response below refreshes it.
        const cachedDept = localStorage.getItem('departmentName');
        if (cachedDept) {
          this.departmentName = cachedDept;
          this.ticket.department = cachedDept;
          this.ticket.departmentId = Number(localStorage.getItem('departmentId')) || null;
        }

        this.assetService.getDepartmentNameByEmployeeID(user.employeeID).subscribe({
          next: (data) => {
            this.departmentName = data.departmentName.name;
            this.ticket.department = this.departmentName
            this.ticket.departmentId = data.departmentName.id;
            localStorage.setItem('departmentName', this.departmentName);
            this.cdr.markForCheck();
          },
          error: (err) => {
            console.error('Failed to fetch department name', err);
            if (!this.departmentName) this.departmentName = 'Not found';
            this.cdr.markForCheck();
          },
        });

        // Arriving from a QR scan (/ticket/new?assetCode=AST-001) — preselect it.
        const scannedAssetCode = this.route.snapshot.queryParamMap.get('assetCode');

        this.assetService.getTicketAssetOptions().subscribe((data: any[]) => {
          this.assets = data.map((asset: any) => ({
            ...asset,
            label: `${asset.assetId} - ${asset.assetName}`
          }));
          if (scannedAssetCode) this.preselectAsset(scannedAssetCode);
          this.cdr.markForCheck();
        });
      }
    }

    this.loadEmployees();

  }



  // Select the scanned asset in the dropdown. If it isn't in the caller's
  // role-scoped list, pull it in on its own — they physically scanned the QR on
  // it, so they must be able to raise a ticket for it.
  private preselectAsset(assetCode: string) {
    const known = this.assets.find(a => a.assetId === assetCode);
    if (known) {
      this.ticket.assetId = known.id;
      this.issueChange();
      return;
    }

    this.assetService.getAssetByAssetId(assetCode).subscribe({
      next: (asset: any) => {
        if (!asset?.id) return;
        this.assets = [
          { ...asset, label: `${asset.assetId} - ${asset.assetName}` },
          ...this.assets,
        ];
        this.ticket.assetId = asset.id;
        this.issueChange();
        this.cdr.markForCheck();
      },
      error: (err: any) => console.error('Failed to load scanned asset', err),
    });
  }

  loadEmployees() {
    this.assetService.getEmployees().subscribe({
      next: (res: any[]) => {
        this.employees = res.map(e => ({
          ...e,
          label: `${e.employeeID} - ${e.name}`,
          value: e.id, // ✅ important: DB id
        }));
        this.cdr.markForCheck();
      },
      error: () => this.toast('error', 'Failed to load employees')
    });
  }
  issueChange() {
    const selectedAsset = this.assets.find(asset => asset.id === this.ticket.assetId);
    if (selectedAsset) {
      this.loadActiveLocation(selectedAsset.id, true);
    } else {
      this.resetActiveLocation();
    }
    this.fetchKbSuggestions();
  }

  private resetActiveLocation() {
    this.locationRequestAssetId = null;
    this.activeLocation = null;
    this.locationRows = [];
    this.locationLoading = false;
    this.locationMissing = false;
    this.raisedAtLocation = '';
  }

  // Ticket.location is a required text column, so the card's summary is what gets
  // saved. The Location input is only shown when the asset has no active location.
  // prefill=false (existing ticket): keep the saved location unless it's blank.
  private loadActiveLocation(assetDbId: number, prefill: boolean) {
    this.resetActiveLocation();
    this.locationRequestAssetId = assetDbId;
    this.locationLoading = true;
    this.cdr.markForCheck();

    this.locationService.getCurrentLocation(assetDbId).subscribe({
      next: (loc: any) => {
        // User may have switched asset while this was in flight.
        if (this.locationRequestAssetId !== assetDbId) return;
        this.activeLocation = loc;
        this.locationRows = this.buildLocationRows(loc);
        this.locationLoading = false;
        const summary = this.locationSummary(loc);
        const saved = String(this.ticket.location ?? '').trim();
        if (summary && (prefill || !saved)) {
          this.ticket.location = summary;
        } else if (!prefill && saved && saved !== summary) {
          this.raisedAtLocation = saved;
        }
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.locationRequestAssetId !== assetDbId) return;
        this.locationLoading = false;
        this.locationMissing = true;
        // No location row (404) — fall back to the asset's free-text location, and
        // only when it has one, so the required Location field isn't blanked.
        const selectedAsset = this.assets.find(a => a.id === assetDbId);
        if (prefill && selectedAsset?.currentLocation) {
          this.ticket.location = selectedAsset.currentLocation;
        }
        this.cdr.markForCheck();
      }
    });
  }

  // "Block A" / "Floor 2" / "Room 204" — skip the prefix when the value already says it
  // ("Ground Floor", "ICU Room 3").
  private withPrefix(prefix: string, value: any): string {
    const v = String(value ?? '').trim();
    if (!v) return '';
    return v.toLowerCase().includes(prefix.toLowerCase()) ? v : `${prefix} ${v}`;
  }

  private locationSummary(loc: any): string {
    const parts = [
      loc?.branch?.name,
      this.withPrefix('Block', loc?.block),
      this.withPrefix('Floor', loc?.floor),
      this.withPrefix('Room', loc?.room),
    ].filter(Boolean);
    const spot = String(loc?.placementLabel ?? '').trim();
    return [parts.join(', '), spot].filter(Boolean).join(' — ');
  }

  // Only the fields that were actually filled in on the asset's Location tab.
  private buildLocationRows(loc: any): { label: string; value: string }[] {
    const text = (v: any) => String(v ?? '').trim();
    const branch = [text(loc?.branch?.name), text(loc?.branch?.city)].filter(Boolean).join(', ');
    const gps = loc?.latitude != null && loc?.longitude != null ? `${loc.latitude}, ${loc.longitude}` : '';
    const responsible = loc?.employeeResponsible
      ? [text(loc.employeeResponsible.employeeID), text(loc.employeeResponsible.name)].filter(Boolean).join(' - ')
      : '';
    const placementType = text(loc?.placementType);
    const mountType = text(loc?.mountType);

    const rows = [
      { label: 'Branch', value: branch },
      { label: 'Block', value: text(loc?.block) },
      { label: 'Floor', value: text(loc?.floor) },
      { label: 'Room', value: text(loc?.room) },
      { label: 'Department', value: text(loc?.departmentSnapshot) },
      { label: 'Placement', value: placementType ? (this.placementTypeLabels[placementType] || placementType) : '' },
      { label: 'Mounted On', value: mountType ? (this.mountTypeLabels[mountType] || mountType) : '' },
      { label: 'Rack', value: text(loc?.rackCode) },
      { label: 'Rack Position', value: text(loc?.rackUnit) },
      { label: 'Port', value: text(loc?.portRef) },
      { label: 'Coverage Area', value: text(loc?.coverageArea) },
      { label: 'Exact Spot', value: text(loc?.placementLabel) },
      { label: 'GPS', value: gps },
      { label: 'Responsible', value: responsible },
    ];
    return rows.filter(r => r.value);
  }

  onDescriptionChange() {
    clearTimeout(this.kbSuggestTimer);
    this.kbSuggestTimer = setTimeout(() => this.fetchKbSuggestions(), 800);
  }

  // Runs in both modes: before raising (to deflect a duplicate) and while working
  // an existing ticket (to show how this machine was fixed last time).
  fetchKbSuggestions() {
    const issueType = this.ticket.issueType;
    const description = this.ticket.detailedDesc;
    const selectedAsset = this.assets.find(a => a.id === this.ticket.assetId);
    if (!issueType && !description) { this.kbSuggestions = []; return; }

    this.kbLoading = true;
    this.kbService.suggest({
      issueType: issueType || undefined,
      description: description || undefined,
      assetId: selectedAsset?.assetId || undefined,
      // Don't let a resolved ticket suggest itself back to the person reading it.
      excludeTicketId: this.ticket.id || undefined
    }).subscribe({
      next: (res) => {
        this.kbSuggestions = res || [];
        this.showKbSuggestions = this.kbSuggestions.length > 0;
        this.kbLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.kbLoading = false; this.cdr.markForCheck(); }
    });
  }

  // Human label for the ranking tier the backend assigned.
  matchLabel(level: string): string {
    switch (level) {
      case 'SAME_ASSET': return 'Same asset';
      case 'SAME_SUBTYPE': return 'Same sub-type';
      case 'SAME_CATEGORY': return 'Same category';
      default: return 'Similar issue';
    }
  }

  toggleSuggestion(index: number) {
    this.expandedSuggestion = this.expandedSuggestion === index ? null : index;
  }

  locationChange(event: string) {
    console.log(this.ticket.location)
  }




  onSubmit(form: NgForm) {
    // Guard first: an invalid form must surface the missing fields and release
    // the button — otherwise Save spins forever with no API call and no feedback.
    if (!form.valid) {
      Object.values(form.controls || {}).forEach((c: any) => c.markAsTouched());
      this.submitting = false;
      const missing = Object.keys(form.controls || {}).filter((k) => form.controls[k]?.invalid);
      this.msg.add({
        severity: 'warn',
        summary: 'Incomplete form',
        detail: missing.length
          ? `Please fill required field(s): ${missing.join(', ')}`
          : 'Please fill all required fields.',
      });
      this.cdr.detectChanges();
      return;
    }
    this.submitting = true;
    if (form.valid) {
      console.log(this.ticket)
      if (this.isEditMode) {
        if (typeof window !== 'undefined' && localStorage) {
          const user = JSON.parse(localStorage.getItem('user') || 'null');
          console.log(user);
          this.ticket.updatedBy = `${user.employeeID} - ${user.username}`;
        }
        if (this.ticket.id) {
          // Send only the editable fields — the loaded ticket carries relations
          // the API cannot write back.
          const { id, issueType, priority, workCategory, detailedDesc, location, photoOfIssue } = this.ticket;
          const rest = { issueType, priority, workCategory, detailedDesc, location, photoOfIssue };
          this.ticketService.updateTicket(id, rest).subscribe({
            next: (response: any) => {
              console.log('Ticket updated:', response);
              // alert('TicketDetails updated successfully');
              this.msg.add({
                severity: 'success',
                summary: 'Updated',
                detail: 'Ticket Updated successfully'
             });
              form.resetForm();
              this.submitting = false;
              this.cdr.markForCheck();
            },
            error: (err: any) => {
              console.error('Error updating ticket:', err);
              // alert('Something went wrong while updating the ticket');
              this.msg.add({severity: 'error',
                summary: 'Error',
                detail: 'Something went wrong while updating the ticket'
              });
              this.submitting = false;
              this.cdr.markForCheck();
            }
          });
        }
      }
      else {
        const { id, asset, department, ...payload } = this.ticket
        this.ticketService.createTicket(payload).subscribe({
          next: (response: any) => {
            console.log('Ticket submitted:', response);
            // alert('TicketDetails saved successfully');
            this.msg.add({
              severity: 'success',
              summary: 'Raised',
              detail: 'Ticket submitted successfully'
           });
            this.submitting = false;
            if (this.ticketImage) {
              this.ticketService.uploadAssetImage(this.ticketImage, response.ticketId).subscribe({
                next: (imageResponse: any) => {
                  console.log('Image uploaded successfully:', imageResponse);
                  this.selectedReportFiles = [];
                },
                error: (imageError: any) => {
                  console.error('Error uploading image:', imageError);
                  // alert('Something went wrong while uploading the ticket image');
                  this.msg.add({severity: 'error',
                    summary: 'Error',
                    detail:'Something went wrong while uploading the ticket image'});
                }
              });
            }
            form.resetForm();
            this.resetActiveLocation();
            this.cdr.markForCheck();
          },
          error: (err: any) => {
            setTimeout(() => { this.submitting = false; this.cdr.detectChanges(); });
            console.error('Error submitting ticket:', err);
            // alert('Something went wrong while saving the ticket');
            this.msg.add({severity: 'error',
              summary: 'Error',
              detail: 'Something went wrong while saving the ticket'
            });
          }
        });
      }
    } else {
      console.error('Form is invalid');
    }
  }

  invaild(control: NgModel) {
    return control.invalid && (control.dirty || control.touched);
  }

  showError(control: NgModel) {
    return this.invaild(control);
  }

  onClear() {
    this.ticket = {
      ticketId: '',
      raisedBy: '',
      department: '',
      assetId: '',
      issueType: null,
      priority: 'medium',
      detailedDesc: '',
      location: '',
      status: 'new',
      departmentId: null,
      id: null,
      photoOfIssue: ''
    }
    this.resetActiveLocation();
  }
  selectedReportFiles: File[] = [];

  onFilesSelected(files: File[]) {
    this.selectedReportFiles = files;
    console.log('Selected files:', files);
    this.ticketImage = files[0]
  }
  getFilteredStatusOptions() {
    const currentIndex = this.statusOrder.indexOf(this.oldTicket?.status ?? '');
    return this.status.map(s => ({
      ...s,
      disabled: this.statusOrder.indexOf(s.value) < currentIndex
    }));
  }
  canEditBasic() {
    return this.userRole === 'EXECUTIVE';
  }

  canAssign() {
    return this.userRole === 'HOD';
  }

  canReassign() {
    return this.userRole === 'HOD';
  }

  canTerminate() {
    return this.userRole === 'HOD';
  }

  canWorkOnTicket() {
    return this.userRole === 'SUPERVISOR' || this.userRole === 'EXECUTIVE';
  }

  canCloseTicket() {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const myEmployeeDbId = user?.employeeDbId;

    const iRaised = !!myEmployeeDbId && this.ticket?.raisedById === myEmployeeDbId;
    const allowedStatus = this.ticket?.status === 'RESOLVED' || this.ticket?.status === 'TERMINATED';

    return iRaised && allowedStatus;
  }
  assignTicket() {
    const toEmployeeId = prompt("Enter Employee ID");
    const comment = prompt("Enter comment");

    if (!toEmployeeId || !comment) return;

    this.ticketService.assignTicket(this.ticket.id, +toEmployeeId, comment)
      .subscribe(() => this.toast('success', 'Assigned successfully'));
  }

  reassignTicket() {
    const toEmployeeId = prompt("Enter Employee ID");
    const comment = prompt("Enter comment");

    if (!toEmployeeId || !comment) return;

    this.ticketService.reassignTicket(this.ticket.id, +toEmployeeId, comment)
      .subscribe(() => this.toast('success', 'Reassigned successfully'));
  }

  terminateTicket() {
    const note = prompt("Enter reason");
    if (!note) return;

    this.ticketService.terminateTicket(this.ticket.id, note)
      .subscribe(() => this.toast('warn', 'Ticket Terminated'));
  }

  closeTicket() {
    const remarks = prompt("Enter remarks");

    if (!remarks) return; // ✅ prevents null & empty

    this.ticketService.closeTicket(this.ticket.id, remarks)
      .subscribe(() => this.toast('success', 'Ticket Closed'));
  }

  updateStatus(status: string) {
    this.ticketService.updateStatus(this.ticket.id, status).subscribe({
      next: () => {
        this.toast('success', `Status updated to ${status}`);
        this.reloadTicket();
      },
      error: () => this.toast('error', 'Failed to update status')
    });
  }
  toast(severity: string, detail: string) {
    this.toastService.add({
      severity,
      summary: "Info",
      detail
    });
  }
  openAssignDialog() {
    this.assignForm.reset();
    this.showAssignDialog = true;
  }

  openReassignDialog() {
    this.reassignForm.reset();
    this.showReassignDialog = true;
  }

  openTerminateDialog() {
    this.terminateForm.reset();
    this.showTerminateDialog = true;
  }

  openCloseDialog() {
    this.closeForm.reset();
    this.showCloseDialog = true;
  }
  submitAssign() {
    this.assigning = true;
    if (!this.ticket?.id || this.assignForm.invalid) return;

    const toEmployeeId = Number(this.assignForm.value.toEmployeeId);
    const comment = String(this.assignForm.value.comment).trim();

    this.ticketService.assignTicket(this.ticket.id, toEmployeeId, comment).subscribe({
      next: () => {
        this.toast('success', 'Ticket assigned successfully');
        this.showAssignDialog = false;
        this.assigning = false;
        this.reloadTicket(); // optional refresh
      },
      error: () => { setTimeout(() => { this.assigning = false; this.cdr.detectChanges(); });
        this.toast('error', 'Failed to assign ticket')}
    });
  }

  submitReassign() {
    this.reassigning = true;
    if (!this.ticket?.id || this.reassignForm.invalid) return;

    const toEmployeeId = Number(this.reassignForm.value.toEmployeeId);
    const comment = String(this.reassignForm.value.comment).trim();

    this.ticketService.reassignTicket(this.ticket.id, toEmployeeId, comment).subscribe({
      next: () => {
        this.toast('success', 'Ticket reassigned successfully');
        this.showReassignDialog = false;
        this.reassigning = false;
        this.reloadTicket();
      },
      error: () => { setTimeout(() => { this.reassigning = false; this.cdr.detectChanges(); });
        this.toast('error', 'Failed to reassign ticket')}
    });
  }

  submitTerminate() {
    if (!this.ticket?.id || this.terminateForm.invalid) return;

    const note = String(this.terminateForm.value.note).trim();

    this.ticketService.terminateTicket(this.ticket.id, note).subscribe({
      next: () => {
        this.toast('warn', 'Ticket terminated');
        this.showTerminateDialog = false;
        this.reloadTicket();
      },
      error: () => this.toast('error', 'Failed to terminate ticket')
    });
  }

  submitClose() {
    if (!this.ticket?.id || this.closeForm.invalid) return;

    const remarks = String(this.closeForm.value.remarks).trim();

    this.ticketService.closeTicket(this.ticket.id, remarks).subscribe({
      next: () => {
        this.toast('success', 'Ticket closed successfully');
        this.showCloseDialog = false;
        this.reloadTicket();
      },
      error: () => this.toast('error', 'Failed to close ticket')
    });
  }
  reloadTicket() {
    const ticketId = this.route.snapshot.paramMap.get('id');
    if (!ticketId) return;

    this.ticketService.getTicketById(ticketId).subscribe({
      next: (data) => {
        setTimeout(() => {
          this.ticket = { ...data };
          this.oldTicket = { ...data };
          this.cdr.detectChanges();
        });
      }
    });
  }
}
