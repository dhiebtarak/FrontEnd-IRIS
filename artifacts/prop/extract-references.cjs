const fs=require('fs'); const ts=require('typescript');
const path='src/app/contracts/facultative-information/facultative-information.component.ts';
let src=fs.readFileSync(path,'utf8');const ast=ts.createSourceFile(path,src,ts.ScriptTarget.Latest,true);
const cls=ast.statements.find(n=>ts.isClassDeclaration(n)); const members=new Map(cls.members.filter(m=>m.name).map(m=>[m.name.getText(ast),m]));
const fields=`cedentSearchControl isCedentLoading isMainCoverLoading isSectionsLoading isExtensionsLoading isCedentDropdownOpen isMainCoverDropdownOpen isCoverageDropdownOpen coverageSearch sectionSearch extensionSearch cedentLookupError mainCoverLookupError sectionsError extensionsError cedentResults coverageCatalog mainCovers sections extensions activeCedentIndex activeMainCoverIndex filteredCoverages filteredMainCovers selectedCoverageIds selectedSectionIds selectedExtensionIds availableSections availableExtensions groupedSections groupedExtensions filteredSections filteredExtensions groupedFilteredSections groupedFilteredExtensions selectedMainCovers selectedMainCover selectedSections selectedExtensions cedentOpenRequests mainCoverOpenRequests`.split(' ');
const methods=`openCedentDropdown closeCedentDropdown openMainCoverDropdown openCoverageDropdown closeMainCoverDropdown closeCoverageDropdown onCoverageSearchInput onCoverageFocusOut selectMainCover toggleMainCover clearMainCoverSelection removeMainCover makePrimaryMainCover isMainCoverSelected isPrimaryMainCover toggleSection onSectionSearchInput removeSection isSectionSelected toggleExtension onExtensionSearchInput removeExtension isExtensionSelected handleMainCoverKeydown setActiveMainCoverIndex formatCoverageLabel isMandatorySection isMandatoryExtension getCoverageParentLabel getSelectedCoverageDescription selectCedent clearCedentSelection handleCedentKeydown setActiveCedentIndex cedentLocationLabel bindCedentSearch bindMainCoverSearch bindCoverageSelection loadCoverageChildren loadExtensionsForSelection syncCedentValidation hasSelectedCedent getCedentLookupTerm moveActiveCedent moveActiveMainCover groupCoverageOptionsByParent clearCoverageChildren setSectionsEnabled setExtensionsEnabled mergeMandatoryIds uniqueCoverageOptions findCoverageOption findCoverageOptions filterCoverageOptions isMainCoverageLevel areNumberArraysEqual clearCedentSelectionError uniquePositiveNumberArray`.split(' ');
const all=[...fields,...methods];const edits=[];let controller=[];
for(const name of all){const m=members.get(name);if(!m)throw Error(name);let code=m.getText(ast).replace(/^private /,'').replace(/this\.formSnapshot\(\)\.coverageSelection/g,'this.selectionSnapshot()').replace(/this\.formSnapshot\.set\(this\.createSnapshot\(\)\);/g,'this.refreshSnapshot();');
 if(name==='bindCoverageSelection')code=code.replace('const coverageControls =',`this.form.controls.coverageSelection.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshSnapshot());\n    this.refreshSnapshot();\n    const coverageControls =`);
 if(name==='loadCoverageChildren')code=code.replace('const validMainCoverIds =','this.refreshSnapshot();\n    const validMainCoverIds =');
 controller.push(code);
 let replacement;
 if(fields.includes(name))replacement=`readonly ${name} = this.references.${name};`;
 else {const params=m.parameters.map(p=>p.getText(ast)).join(', ');const args=m.parameters.map(p=>p.name.getText(ast)).join(', ');replacement=`${m.modifiers?.some(x=>x.kind===ts.SyntaxKind.PrivateKeyword)?'private ':''}${name}(${params}) { return this.references.${name}(${args}); }`;}
 edits.push([m.getStart(ast),m.end,replacement]);
}
for(const name of ['selectedCedentName','isHydratingCoverage']){const m=members.get(name);edits.push([m.getStart(ast),m.end,`private get ${name}() { return this.references.${name}; }\n  private set ${name}(value: ${name==='selectedCedentName'?'string':'boolean'}) { this.references.${name} = value; }`]);}
const view=members.get('coveragePicker');edits.push([view.getStart(ast),view.end,'get coveragePicker() { return this.references.coveragePicker; }']);
for(const [a,b,r]of edits.sort((a,b)=>b[0]-a[0]))src=src.slice(0,a)+r+src.slice(b);
src=src.replace("  readonly typeRoute =",`  readonly references = new ContractReferenceState(() => this.form, this.contractsService, this.destroyRef);\n  readonly typeRoute =`);
src=src.replace("import { CommonModule }",`import { ContractReferenceState } from '../shared/contract-reference-state';\nimport { ContractCedentSelectorComponent, ContractCoverageSelectorComponent } from '../shared/contract-reference-selectors';\nimport { CommonModule }`);
src=src.replace('imports: [','imports: [ContractCedentSelectorComponent, ContractCoverageSelectorComponent, ');
fs.mkdirSync('src/app/contracts/shared',{recursive:true});
const head=`import { DestroyRef, ElementRef, signal, computed } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, of, merge, map, tap, debounceTime, distinctUntilChanged, switchMap, catchError, finalize, forkJoin } from 'rxjs';
import { CedentReference, CoverageOption } from '../../shared/models/contract.model';
import { ContractsService } from '../../shared/services/contracts.service';
export type CoverageSelectionForm = FormGroup<{primaryMainCoverId:FormControl<number|null>;coverageIds:FormControl<number[]>;mainCoverId:FormControl<number|null>;sectionIds:FormControl<number[]>;extensionIds:FormControl<number[]>}>;
type ReferenceForm = {controls:{counterpartyId:FormControl<number|null>;coverageSelection:CoverageSelectionForm}};
type CoverageOptionGroup = {parentLabel:string;items:CoverageOption[]};
// Extracted from Facultative intake. Both contract forms share the same reference behavior.
export class ContractReferenceState {
  constructor(private readonly getForm:()=>ReferenceForm, private readonly contractsService:ContractsService, private readonly destroyRef:DestroyRef) {}
  get form() { return this.getForm(); }
  selectedCedentName='';
  isHydratingCoverage=false;
  coveragePicker?:ElementRef<HTMLElement>;
  readonly selectionSnapshot=signal({primaryMainCoverId:null as number|null,coverageIds:[] as number[],mainCoverId:null as number|null,sectionIds:[] as number[],extensionIds:[] as number[]});
  refreshSnapshot() { this.selectionSnapshot.set(this.form.controls.coverageSelection.getRawValue()); }
  hasError(path:string,errorName:string):boolean { const control=path.startsWith('coverageSelection.')?this.form.controls.coverageSelection.get(path.slice(18)):this.form.controls.counterpartyId; return !!control && (control.touched||control.dirty) && control.hasError(errorName); }
`;
fs.writeFileSync('src/app/contracts/shared/contract-reference-state.ts',head+controller.join('\n\n')+'\n}\n');
fs.writeFileSync(path,src);
// Move exact existing selector markup into shared presenters; rewrite binding expressions only.
const htmlPath=path.replace('.ts','.html');let html=fs.readFileSync(htmlPath,'utf8').replace(/\r\n/g,'\n');
const cs=html.indexOf('              <div class="md:col-span-2">\n                <label class="mb-2 block text-sm font-semibold text-iris-navy" for="cedentSearch"');
const ce=html.indexOf('\n              <div>\n                <label class="mb-2 block text-sm font-semibold text-iris-navy" for="currencyId"',cs);
const vs=html.indexOf('              <div class="contents" formGroupName="coverageSelection">');const ve=html.indexOf('\n              <div>\n                <label class="mb-2 block text-sm font-semibold text-iris-navy" for="sumInsured"',vs);
if([cs,ce,vs,ve].some(n=>n<0))throw Error('HTML anchors');
let cedent=html.slice(cs,ce).replace('class="md:col-span-2"','class="block" (focusout)="focusOut($event)"');let cov=html.slice(vs,ve).replace(' formGroupName="coverageSelection"','');
const names=new Set([...fields,...methods,'form','hasError']);
const expr=s=>s.replace(/\b[A-Za-z_$][\w$]*\b/g,(w,offset,str)=>names.has(w)&&str[offset-1]!=='.'?`state.${w}`:w);
function bindings(h){return h.replace(/((?:\[[^\]]+\]|\([^)]*\))=")([^"]*)(")/g,(_,a,b,c)=>a+expr(b)+c).replace(/{{([\s\S]*?)}}/g,(_,e)=>'{{'+expr(e)+'}}').replace(/(@(?:else if|if|for)\s*\()([\s\S]*?)(\)\s*\{)/g,(_,a,b,c)=>a+expr(b)+c);}
fs.writeFileSync('src/app/contracts/shared/contract-cedent-selector.html',bindings(cedent));fs.writeFileSync('src/app/contracts/shared/contract-coverage-selector.html',bindings(cov));
html=html.slice(0,vs)+'              <app-contract-coverage-selector class="contents" [state]="references" />\n'+html.slice(ve);
html=html.slice(0,cs)+'              <app-contract-cedent-selector class="md:col-span-2" [state]="references" />\n'+html.slice(ce);
fs.writeFileSync(htmlPath,html);
fs.writeFileSync('src/app/contracts/shared/contract-reference-selectors.ts',`import { CommonModule } from '@angular/common';
import { Component, Input, ViewChild, ElementRef, AfterViewInit, HostListener, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ContractReferenceState } from './contract-reference-state';
@Component({selector:'app-contract-cedent-selector',standalone:true,imports:[CommonModule,ReactiveFormsModule],templateUrl:'./contract-cedent-selector.html'})
export class ContractCedentSelectorComponent {
 @Input({required:true}) state!:ContractReferenceState;
 private readonly element=inject(ElementRef<HTMLElement>);
 focusOut(event:FocusEvent) { if(!this.element.nativeElement.contains(event.relatedTarget as Node|null))this.state.closeCedentDropdown(); }
 @HostListener('document:pointerdown',['$event']) outside(event:PointerEvent) { if(!this.element.nativeElement.contains(event.target as Node|null))this.state.closeCedentDropdown(); }
}
@Component({selector:'app-contract-coverage-selector',standalone:true,imports:[CommonModule,ReactiveFormsModule],templateUrl:'./contract-coverage-selector.html'})
export class ContractCoverageSelectorComponent implements AfterViewInit {
 @Input({required:true}) state!:ContractReferenceState;
 @ViewChild('coveragePicker') picker?:ElementRef<HTMLElement>;
 ngAfterViewInit(){this.state.coveragePicker=this.picker;}
 @HostListener('document:pointerdown',['$event']) outside(event:PointerEvent) { if(!this.picker?.nativeElement.contains(event.target as Node|null))this.state.closeCoverageDropdown(); }
}
`);
